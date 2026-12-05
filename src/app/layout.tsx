import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OfferShield — Fake Job, Internship & Task Scam Forensic Inspector",
  description:
    "Verify job offers, recruiter emails, career links, and offer letters before paying any deposit or sharing Aadhaar/PAN.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
