# OfferXRay — Forensic Inspector for Job, Internship & Task Scams

**PromptWars x Quad Bengaluru** · *Stage 01: The Approach* · Built in English for Students, First-Time Job Seekers, and Automated Verification.

> **Spot it. Stop it. Before it costs anything.**  
> OfferXRay verifies recruiter emails, job offer letters, WhatsApp/Telegram task pitches, and hiring portal links **before** a candidate pays a "refundable deposit" or shares Aadhaar/PAN documents.

---

## Why OfferXRay?
Students and job seekers in India actively verify sketchy recruiter messages and career portals on the web before paying "laptop/registration fees" or sideloading `.apk` onboarding apps. Instead of acting as a generic black-box LLM wrapper, OfferXRay runs a **4-stage verifiable forensic pipeline**:

1. **Live DNS, MX & Safe Page Check (`src/lib/domainForensics.ts`):**
   - Resolves mail (`MX`) and host (`A`) records via `node:dns/promises`.
   - Performs SSRF-hardened live URL inspection to detect redirects and page title spoofing while blocking localhost/private IP ranges and `.apk` binaries.
2. **Employer Brand & Typosquatting Matrix (`src/lib/brands.ts`):**
   - Cross-checks 30+ major Indian & global employers (`TCS`, `Infosys`, `Wipro`, `HCLTech`, `Accenture`, `Amazon`, `Flipkart`, `HDFC`, `SBI`, `ISRO`, `DRDO`, etc.) against free consumer HR emails (`@gmail.com`, `@outlook.com`), Levenshtein edit distance, and visual homoglyph spoofing (`rn → m`, `0 → o`, `1 → l`).
3. **5-Hook Cognitive Manipulation Profiler (`src/lib/manipulationEngine.ts`):**
   - Scores and highlights exact clauses inline across 5 psychological hooks:
     - **Fee / Deposit Trap** *(with negated zero-fee disclaimer handling to prevent false positives)*
     - **Authority & Brand Impersonation**
     - **Artificial Urgency**
     - **Premature KYC Harvest**
     - **Prepaid Task / Greed Ladder**
   - Separates **Positive Trust Signals** from **Forensic Red Flags**.
4. **Gemini Multimodal Fusion (`src/lib/geminiAnalyzer.ts`):**
   - Uses `gemini-3.5-flash-lite` (with structured `responseSchema` and automatic deterministic fallback) to inspect uploaded offer-letter/chat screenshots and synthesize plain-English guidance without overriding deterministic safety invariants.

---

## API Endpoints

- `GET /api/health` — Service status and Gemini readiness.
- `GET /api/presets` — 4 realistic Indian test cases (3 scam archetypes + 1 legitimate campus offer control).
- `POST /api/analyze` — Runs the 4-stage pipeline and returns `riskScore`, `verdict`, `pipelineSteps`, `domainAudit`, `hooks`, `highlightedClauses`, `visualFindings`, `trustSignals`, `redFlags`, and `actionKit`.

## Pages
- `/` — Interactive OfferXRay Forensic Workbench (4 1-click scenarios, custom intake, multimodal screenshot/offer letter X-Ray, inline clause highlights, 5-hook profiler, live DNS/MX audit, Read Verdict Aloud TTS, JSON trace).
- `/how-it-works` — Transparent explanation of the 4-stage pipeline, 5 psychological hooks, and false-positive prevention.
- `/recovery` — Golden-hour 1930 cybercrime helpline checklist, safe bluff-caller replies, and verified official career portals.

---

## Reproducible Local Setup (Nix Flake)

```bash
cp .env.example .env.local
# Add GEMINI_API_KEY=... (optional — deterministic forensics run without it too)

nix develop
npm install
npm test
npm run dev
```

## Verification
- Automated Vitest suite (`src/lib/analyzeOffer.test.ts`): covers TCS deposit scams, Telegram prepaid task ladders, Infosys `.apk` + KYC scams, legitimate campus offer zero-false-positive control, Levenshtein/homoglyph spoofing, and SSRF guards.
