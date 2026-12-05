import dns from "node:dns/promises";
import net from "node:net";
import {
  EMPLOYER_BRANDS,
  FREE_EMAIL_DOMAINS,
  SUSPICIOUS_TLDS,
  URL_SHORTENERS,
  type EmployerBrand,
} from "./brands";
import type { DomainAuditResult, LivePageFetchResult } from "./types";

const DNS_TIMEOUT_MS = 2500;
const FETCH_TIMEOUT_MS = 2500;

export function extractEmails(text: string): string[] {
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  return Array.from(new Set(matches.map((e) => e.toLowerCase())));
}

export function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;!?]+$/, ""))));
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function hostMatchesOfficialDomain(host: string, officialDomains: string[]): boolean {
  const normalized = host.toLowerCase().replace(/^www\./, "");
  return officialDomains.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`),
  );
}

export function detectClaimedBrand(
  text: string,
  senderEmail?: string,
  portalUrl?: string,
): EmployerBrand | null {
  const haystack = `${text} ${senderEmail ?? ""} ${portalUrl ?? ""}`.toLowerCase();
  for (const brand of EMPLOYER_BRANDS) {
    for (const alias of brand.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
      if (regex.test(haystack)) {
        return brand;
      }
    }
  }
  return null;
}

function normalizeHomoglyphs(input: string): string {
  return input
    .toLowerCase()
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/0/g, "o")
    .replace(/1/g, "l")
    .replace(/3/g, "e")
    .replace(/5/g, "s")
    .replace(/@/g, "a");
}

export function evaluateTyposquatting(
  hosts: Array<string | null>,
  brand: EmployerBrand | null,
): { detected: boolean; reason: string | null; editDistance: number | null } {
  const candidateHosts = hosts.filter((h): h is string => Boolean(h));
  for (const rawHost of candidateHosts) {
    const host = rawHost.toLowerCase().replace(/^www\./, "");
    if (FREE_EMAIL_DOMAINS.has(host) || URL_SHORTENERS.has(host)) continue;

    // 1. Check against claimed brand first
    const brandsToCheck = brand ? [brand] : EMPLOYER_BRANDS;
    for (const candidateBrand of brandsToCheck) {
      if (hostMatchesOfficialDomain(host, candidateBrand.officialDomains)) {
        continue;
      }
      const normalizedHost = normalizeHomoglyphs(host);
      // Check if domain embeds brand alias (e.g. infosys-india-hiring.com or arnazon-jobs.com)
      const matchedAlias = candidateBrand.aliases.find((alias) => {
        const compact = alias.replace(/\s+/g, "");
        return compact.length >= 3 && (host.includes(compact) || normalizedHost.includes(compact));
      });
      if (matchedAlias) {
        return {
          detected: true,
          reason: `Domain "${host}" mimics "${matchedAlias}" while differing from official ${candidateBrand.officialDomains[0]}.`,
          editDistance: null,
        };
      }

      // Check Levenshtein distance against full SLD and hyphen-separated tokens (e.g. amazn-jobs.com)
      const hostLabel = host.split(".")[0] ?? "";
      const hostTokens = [hostLabel, ...hostLabel.split(/[-_]+/)].filter((t) => t.length >= 4);
      for (const official of candidateBrand.officialDomains) {
        const officialLabel = official.split(".")[0] ?? "";
        if (officialLabel.length < 4) continue;
        for (const token of hostTokens) {
          const dist = Math.min(
            levenshteinDistance(token, officialLabel),
            levenshteinDistance(normalizeHomoglyphs(token), officialLabel),
          );
          if (dist > 0 && dist <= 2) {
            return {
              detected: true,
              reason: `Lookalike domain "${host}" is ${dist} character(s) away from official "${official}".`,
              editDistance: dist,
            };
          }
        }
      }
    }
  }

  return { detected: false, reason: null, editDistance: null };
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

async function checkMxValid(domain: string): Promise<boolean | null> {
  try {
    const records = await withTimeout(dns.resolveMx(domain), DNS_TIMEOUT_MS, null);
    if (records === null) return false;
    return records.length > 0;
  } catch {
    return false;
  }
}

async function checkDomainResolves(host: string): Promise<boolean | null> {
  try {
    const ipv4 = await withTimeout(dns.resolve4(host), DNS_TIMEOUT_MS, null);
    if (ipv4 && ipv4.length > 0) return true;
    const mx = await withTimeout(dns.resolveMx(host), DNS_TIMEOUT_MS, null);
    return Boolean(mx && mx.length > 0);
  } catch {
    return false;
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === "::1" ||
      lower.startsWith("fe80:") ||
      lower.startsWith("fc") ||
      lower.startsWith("fd")
    );
  }
  return true;
}

export function isUnsafeHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    net.isIP(lower) > 0
  ) {
    return net.isIP(lower) > 0 ? isPrivateOrReservedIp(lower) : true;
  }
  return false;
}

async function safeInspectPage(rawUrl: string): Promise<LivePageFetchResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      fetched: false,
      finalUrl: null,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: "Malformed URL syntax",
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      fetched: false,
      finalUrl: null,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: `Blocked non-HTTP protocol (${parsed.protocol})`,
    };
  }

  if (isUnsafeHostname(parsed.hostname)) {
    return {
      fetched: false,
      finalUrl: null,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: "Blocked private/local hostname (SSRF protection)",
    };
  }

  if (rawUrl.toLowerCase().includes(".apk")) {
    return {
      fetched: false,
      finalUrl: rawUrl,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: "Skipped fetch: direct Android .apk binary URL flagged",
    };
  }

  // Verify resolved IP isn't private before connecting
  try {
    const addrs = await withTimeout(dns.lookup(parsed.hostname, { all: true }), DNS_TIMEOUT_MS, []);
    if (!addrs.length) {
      return {
        fetched: false,
        finalUrl: null,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: "Domain did not resolve in DNS",
      };
    }
    if (addrs.some((a) => isPrivateOrReservedIp(a.address))) {
      return {
        fetched: false,
        finalUrl: null,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: "Blocked private IP target",
      };
    }
  } catch {
    return {
      fetched: false,
      finalUrl: null,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: "DNS lookup failed",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "OfferShield-ForensicBot/1.0" },
    });
    clearTimeout(timer);

    const finalHost = res.url ? new URL(res.url).hostname : parsed.hostname;
    const redirected = finalHost.toLowerCase() !== parsed.hostname.toLowerCase();
    const contentType = res.headers.get("content-type") ?? "";

    let title: string | null = null;
    if (contentType.includes("text/html")) {
      const text = (await res.text()).slice(0, 32768);
      const match = text.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
      if (match) title = match[1].trim().replace(/\s+/g, " ");
    }

    return {
      fetched: true,
      finalUrl: res.url || rawUrl,
      statusCode: res.status,
      pageTitle: title,
      redirectedToDifferentHost: redirected,
      note: `HTTP ${res.status}${redirected ? ` (redirected to ${finalHost})` : ""}`,
    };
  } catch {
    clearTimeout(timer);
    return {
      fetched: false,
      finalUrl: null,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: "Live page timed out or refused connection",
    };
  }
}

export async function runDomainForensics(
  text: string,
  explicitEmail?: string,
  explicitUrl?: string,
  options?: { skipNetwork?: boolean },
): Promise<DomainAuditResult> {
  const textEmails = extractEmails(text);
  const textUrls = extractUrls(text);

  const senderEmail = explicitEmail?.trim() ? explicitEmail.trim().toLowerCase() : (textEmails[0] ?? null);
  const portalUrl = explicitUrl?.trim() ? explicitUrl.trim() : (textUrls[0] ?? null);

  const senderDomain = senderEmail?.includes("@") ? senderEmail.split("@")[1] ?? null : null;

  let portalHost: string | null = null;
  if (portalUrl) {
    try {
      portalHost = new URL(portalUrl.startsWith("http") ? portalUrl : `https://${portalUrl}`).hostname.toLowerCase();
    } catch {
      portalHost = null;
    }
  }

  const claimedBrand = detectClaimedBrand(text, senderEmail ?? undefined, portalUrl ?? undefined);
  const isFreeEmail = senderDomain ? FREE_EMAIL_DOMAINS.has(senderDomain) : false;

  const senderDomainMatchesBrand =
    claimedBrand && senderDomain
      ? hostMatchesOfficialDomain(senderDomain, claimedBrand.officialDomains)
      : null;

  const portalDomainMatchesBrand =
    claimedBrand && portalHost
      ? hostMatchesOfficialDomain(portalHost, claimedBrand.officialDomains)
      : null;

  const tld = portalHost ? portalHost.split(".").pop() ?? "" : "";
  const suspiciousTld = Boolean(tld && SUSPICIOUS_TLDS.has(tld));
  const isShortener = Boolean(portalHost && URL_SHORTENERS.has(portalHost.replace(/^www\./, "")));
  const hasApkDownload = /\.apk(\?|$|#|\s)/i.test(`${portalUrl ?? ""} ${text}`);

  const typosquatting = evaluateTyposquatting([senderDomain, portalHost], claimedBrand);

  let senderMxValid: boolean | null = null;
  let portalDnsValid: boolean | null = null;
  let livePageFetch: LivePageFetchResult = {
    fetched: false,
    finalUrl: null,
    statusCode: null,
    pageTitle: null,
    redirectedToDifferentHost: false,
    note: portalUrl ? "Live fetch skipped" : "No portal URL provided",
  };

  if (!options?.skipNetwork) {
    const [mxRes, dnsRes, pageRes] = await Promise.all([
      senderDomain ? checkMxValid(senderDomain) : Promise.resolve(null),
      portalHost ? checkDomainResolves(portalHost) : Promise.resolve(null),
      portalUrl ? safeInspectPage(portalUrl) : Promise.resolve(livePageFetch),
    ]);
    senderMxValid = mxRes;
    portalDnsValid = dnsRes;
    livePageFetch = pageRes;
  }

  return {
    claimedBrand: claimedBrand?.name ?? null,
    officialDomain: claimedBrand?.officialDomains[0] ?? null,
    officialCareersUrl: claimedBrand?.officialCareersUrl ?? null,
    senderEmail,
    senderDomain,
    isFreeEmail,
    senderMxValid,
    senderDomainMatchesBrand,
    portalUrl,
    portalHost,
    portalDnsValid,
    portalDomainMatchesBrand,
    suspiciousTld,
    isShortener,
    hasApkDownload,
    typosquatting,
    livePageFetch,
  };
}
