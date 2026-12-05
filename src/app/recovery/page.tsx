import { AppHeader } from "@/components/AppHeader";
import { CopyBluffReplyButton } from "@/components/CopyBluffReplyButton";

const BLUFF_REPLY =
  "Thank you for reaching out. Per company policy, I only verify job offers and submit documents through an official corporate email domain and the company's official careers portal. Please email me from your official corporate address.";

const OFFICIAL_PORTALS = [
  {
    company: "Tata Consultancy Services (TCS)",
    domain: "Official: @tcs.com · Portal: www.tcs.com/careers",
    url: "https://www.tcs.com/careers",
    label: "tcs.com/careers",
  },
  {
    company: "Infosys Limited",
    domain: "Official: @infosys.com · Portal: infosys.com/careers",
    url: "https://www.infosys.com/careers/",
    label: "infosys.com/careers",
  },
  {
    company: "Wipro Limited",
    domain: "Official: @wipro.com · Portal: careers.wipro.com",
    url: "https://careers.wipro.com",
    label: "careers.wipro.com",
  },
  {
    company: "Accenture India",
    domain: "Official: @accenture.com · Portal: accenture.com/in-en/careers",
    url: "https://www.accenture.com/in-en/careers",
    label: "accenture.com/careers",
  },
  {
    company: "Cognizant",
    domain: "Official: @cognizant.com · Portal: careers.cognizant.com",
    url: "https://careers.cognizant.com",
    label: "careers.cognizant.com",
  },
  {
    company: "Amazon India",
    domain: "Official: @amazon.com · Portal: amazon.jobs",
    url: "https://www.amazon.jobs",
    label: "amazon.jobs",
  },
  {
    company: "Google",
    domain: "Official: @google.com · Portal: careers.google.com",
    url: "https://careers.google.com",
    label: "careers.google.com",
  },
];

export default function RecoveryPage() {
  return (
    <>
      <AppHeader active="recovery" />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg focus:outline-none"
      >
        {/* Golden Hour Emergency Banner */}
        <section className="bg-light-error-container border border-light-error rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="max-w-prose flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[20px] text-light-error"
                aria-hidden="true"
              >
                emergency
              </span>
              <h2 className="font-headline text-headline-md text-light-on-error-container">
                Already Paid or Shared Aadhaar/PAN? Act Within the Golden Hour
              </h2>
            </div>
            <p className="font-body text-body-md text-light-on-error-container text-pretty">
              Call the National Cybercrime Helpline <strong>1930</strong> immediately to freeze the
              recipient&apos;s UPI/bank trail, and file a formal complaint at{" "}
              <strong>cybercrime.gov.in</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded bg-light-error text-light-on-error font-label text-label-lg hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                open_in_new
              </span>
              <span>File at cybercrime.gov.in</span>
            </a>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left: 3-Step Recovery Checklist + Bluff-Caller Reply */}
          <section className="lg:col-span-5 flex flex-col gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Immediate Recovery Checklist
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Follow these steps in order if money or IDs were shared
                </p>
              </header>

              <ol className="flex flex-col gap-gutter-sm">
                <li className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex items-start gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-light-primary font-semibold shrink-0">
                    01
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">
                      Dial 1930 &amp; Freeze UPI Trail
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Keep your UTR/transaction ID, date, amount, scammer&apos;s UPI ID, and a
                      downloaded OfferXRay forensic report ready.
                    </p>
                  </div>
                </li>
                <li className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex items-start gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-light-primary font-semibold shrink-0">
                    02
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">
                      Lock Aadhaar Biometrics (mAadhaar)
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      If you sent Aadhaar/PAN, lock biometrics on uidai.gov.in and monitor CIBIL for
                      unauthorized loans.
                    </p>
                  </div>
                </li>
                <li className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex items-start gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-light-primary font-semibold shrink-0">
                    03
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">
                      Uninstall Any .APK Files
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      If you installed an external .apk, turn off mobile data, uninstall it, and
                      change banking passwords.
                    </p>
                  </div>
                </li>
              </ol>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <header className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Safe Bluff-Caller Reply
                </h3>
                <CopyBluffReplyButton text={BLUFF_REPLY} />
              </header>
              <p className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface">
                {BLUFF_REPLY}
              </p>
            </article>
          </section>

          {/* Right: Verified Official Career Portals Directory */}
          <section className="lg:col-span-7">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface">
                    Verified Official Career Portals
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Always cross-check your application ID directly on these authentic domains
                  </p>
                </div>
                <span className="material-symbols-outlined text-[20px] text-safe" aria-hidden="true">
                  verified
                </span>
              </header>

              <div className="divide-y divide-light-outline-variant/60 flex flex-col gap-3">
                {OFFICIAL_PORTALS.map((portal) => (
                  <div
                    key={portal.company}
                    className="pt-3 first:pt-0 flex flex-wrap items-center justify-between gap-gutter-sm"
                  >
                    <div>
                      <p className="font-label text-label-lg text-light-on-surface">
                        {portal.company}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant">
                        {portal.domain}
                      </p>
                    </div>
                    <a
                      href={portal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container"
                    >
                      <span>{portal.label}</span>
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        open_in_new
                      </span>
                    </a>
                  </div>
                ))}
              </div>
            </article>
          </section>
        </div>
      </main>
    </>
  );
}
