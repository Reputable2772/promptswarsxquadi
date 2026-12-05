import Link from "next/link";

interface AppHeaderProps {
  active: "workbench" | "how-it-works" | "recovery";
}

export function AppHeader({ active }: AppHeaderProps) {
  const linkClass = (isActive: boolean) =>
    isActive
      ? "px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-primary font-label text-label-md shadow-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
      : "px-3 py-1.5 rounded text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md whitespace-nowrap transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary";

  return (
    <header className="bg-light-surface-container-lowest border-b border-light-outline-variant">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded focus:bg-light-primary focus:text-light-on-primary focus:font-label focus:text-label-md"
      >
        Skip to main content
      </a>
      <div className="max-w-[1360px] mx-auto px-4 sm:px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-lg flex-wrap">
          <Link href="/" className="flex items-center gap-gutter-sm group">
            <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                shield_lock
              </span>
            </div>
            <div>
              <h1 className="font-headline text-headline-md text-light-on-surface leading-none">
                OfferXRay
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                Check if a job offer or message is real or a scam
              </p>
            </div>
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="print:hidden flex items-center gap-1 bg-light-surface-container-low p-1 rounded border border-light-outline-variant"
          >
            <Link
              href="/"
              aria-current={active === "workbench" ? "page" : undefined}
              className={linkClass(active === "workbench")}
            >
              Check Offer
            </Link>
            <Link
              href="/how-it-works"
              aria-current={active === "how-it-works" ? "page" : undefined}
              className={linkClass(active === "how-it-works")}
            >
              How It Works
            </Link>
            <Link
              href="/recovery"
              aria-current={active === "recovery" ? "page" : undefined}
              className={linkClass(active === "recovery")}
            >
              Help &amp; 1930
            </Link>
          </nav>
        </div>

        <div className="print:hidden flex items-center gap-gutter-sm">
          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-light-error-container/60 border border-light-error/30 text-light-on-error-container hover:bg-light-error-container transition-colors duration-150 ease-out"
          >
            <span className="material-symbols-outlined text-[16px] text-light-error" aria-hidden="true">
              call
            </span>
            <span className="font-label text-label-md whitespace-nowrap">
              Helpline 1930 · Report Scam
            </span>
          </a>
        </div>
      </div>
    </header>
  );
}
