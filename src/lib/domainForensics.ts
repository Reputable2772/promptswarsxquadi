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

export function isPrivateOrReservedIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
    if (lower.startsWith("::ffff:")) {
      const mappedV4 = lower.slice(7);
      if (net.isIPv4(mappedV4)) return isPrivateOrReservedIp(mappedV4);
    }
    return (
      lower === "::1" ||
      lower === "::" ||
      lower === "0:0:0:0:0:0:0:1" ||
      lower.startsWith("fe80:") ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("ff")
    );
  }
  return true;
}

export function isUnsafeHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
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

const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 32_768;

async function readHtmlChunkBounded(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let result = "";
  try {
    while (totalBytes < MAX_HTML_BYTES) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      totalBytes += value.byteLength;
      result += decoder.decode(value, { stream: true });
      if (/<\/title>/i.test(result)) break;
    }
    await reader.cancel().catch(() => {});
  } catch {
    // Ignore stream cancellation errors after partial title read
  }
  return result.slice(0, MAX_HTML_BYTES);
}

async function validatePublicHttpTarget(
  rawUrl: string,
): Promise<{ ok: true; url: URL } | { ok: false; result: LivePageFetchResult }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      ok: false,
      result: {
        fetched: false,
        finalUrl: null,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: "Malformed URL syntax",
      },
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      ok: false,
      result: {
        fetched: false,
        finalUrl: null,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: `Blocked non-HTTP protocol (${parsed.protocol})`,
      },
    };
  }

  if (isUnsafeHostname(parsed.hostname)) {
    return {
      ok: false,
      result: {
        fetched: false,
        finalUrl: null,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: "Blocked private/local hostname (SSRF protection)",
      },
    };
  }

  if (rawUrl.toLowerCase().includes(".apk")) {
    return {
      ok: false,
      result: {
        fetched: false,
        finalUrl: rawUrl,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: "Skipped fetch: direct Android .apk binary URL flagged",
      },
    };
  }

  try {
    const addrs = await withTimeout(dns.lookup(parsed.hostname, { all: true }), DNS_TIMEOUT_MS, []);
    if (!addrs.length) {
      return {
        ok: false,
        result: {
          fetched: false,
          finalUrl: null,
          statusCode: null,
          pageTitle: null,
          redirectedToDifferentHost: false,
          note: "Domain did not resolve in DNS",
        },
      };
    }
    if (addrs.some((a) => isPrivateOrReservedIp(a.address))) {
      return {
        ok: false,
        result: {
          fetched: false,
          finalUrl: null,
          statusCode: null,
          pageTitle: null,
          redirectedToDifferentHost: false,
          note: "Blocked private IP target",
        },
      };
    }
  } catch {
    return {
      ok: false,
      result: {
        fetched: false,
        finalUrl: null,
        statusCode: null,
        pageTitle: null,
        redirectedToDifferentHost: false,
        note: "DNS lookup failed",
      },
    };
  }

  return { ok: true, url: parsed };
}

async function safeInspectPage(rawUrl: string): Promise<LivePageFetchResult> {
  const initialValidation = await validatePublicHttpTarget(rawUrl);
  if (!initialValidation.ok) return initialValidation.result;

  const initialHost = initialValidation.url.hostname.toLowerCase();
  let currentUrl = initialValidation.url.toString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": "OfferShield-ForensicBot/1.0" },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        await res.body?.cancel().catch(() => {});
        if (!location || hop === MAX_REDIRECTS) {
          clearTimeout(timer);
          return {
            fetched: true,
            finalUrl: currentUrl,
            statusCode: res.status,
            pageTitle: null,
            redirectedToDifferentHost: new URL(currentUrl).hostname.toLowerCase() !== initialHost,
            note: `HTTP ${res.status} (redirect limit reached)`,
          };
        }

        const nextTarget = new URL(location, currentUrl).toString();
        const hopCheck = await validatePublicHttpTarget(nextTarget);
        if (!hopCheck.ok) {
          clearTimeout(timer);
          return {
            ...hopCheck.result,
            redirectedToDifferentHost: true,
            note: `Blocked unsafe redirect target: ${hopCheck.result.note}`,
          };
        }
        currentUrl = hopCheck.url.toString();
        continue;
      }

      clearTimeout(timer);
      const finalHost = new URL(currentUrl).hostname.toLowerCase();
      const redirected = finalHost !== initialHost;
      const contentType = res.headers.get("content-type") ?? "";

      let title: string | null = null;
      if (contentType.includes("text/html")) {
        const html = await readHtmlChunkBounded(res);
        const match = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
        if (match) title = match[1].trim().replace(/\s+/g, " ");
      } else {
        await res.body?.cancel().catch(() => {});
      }

      return {
        fetched: true,
        finalUrl: currentUrl,
        statusCode: res.status,
        pageTitle: title,
        redirectedToDifferentHost: redirected,
        note: `HTTP ${res.status}${redirected ? ` (redirected to ${finalHost})` : ""}`,
      };
    }

    clearTimeout(timer);
    return {
      fetched: false,
      finalUrl: null,
      statusCode: null,
      pageTitle: null,
      redirectedToDifferentHost: false,
      note: "Too many redirects",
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
