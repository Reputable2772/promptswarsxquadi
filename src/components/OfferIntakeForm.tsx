"use client";

import type { RefObject } from "react";

interface OfferIntakeFormProps {
  recruiterEmail: string;
  portalUrl: string;
  offerText: string;
  imageBase64: string | null;
  imageName: string | null;
  decodedQrPayload: string | null;
  uploadStatus: string;
  errorMsg: string | null;
  isLoading: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  textAreaRef: RefObject<HTMLTextAreaElement | null>;
  onChangeEmail: (value: string) => void;
  onChangePortalUrl: (value: string) => void;
  onChangeOfferText: (value: string) => void;
  onFileSelected: (file: File | undefined) => void;
  onLoadSampleImage: () => void;
  onClearImage: () => void;
  onClearAll: () => void;
  onSubmit: () => void;
}

export function OfferIntakeForm({
  recruiterEmail,
  portalUrl,
  offerText,
  imageBase64,
  imageName,
  decodedQrPayload,
  uploadStatus,
  errorMsg,
  isLoading,
  fileInputRef,
  textAreaRef,
  onChangeEmail,
  onChangePortalUrl,
  onChangeOfferText,
  onFileSelected,
  onLoadSampleImage,
  onClearImage,
  onClearAll,
  onSubmit,
}: OfferIntakeFormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
    >
      <header className="flex items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="font-title text-title-md text-light-on-surface">
            Custom Offer &amp; Link Check
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Edit any field or paste your own text, email, link, or screenshot
          </p>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          aria-label="Clear form for custom check"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container-low text-light-primary border border-light-outline-variant hover:border-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary font-label text-label-sm transition-colors cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            ink_eraser
          </span>
          <span>Clear</span>
        </button>
      </header>

      <div className="flex flex-col gap-gutter-sm">
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface">
            Recruiter Email (optional)
          </span>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
            >
              alternate_email
            </span>
            <input
              type="text"
              value={recruiterEmail}
              onChange={(e) => onChangeEmail(e.target.value)}
              placeholder="hr.tcs.onboarding@gmail.com"
              inputMode="email"
              autoComplete="off"
              className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-mono text-mono-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
            />
          </div>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface">
            Website / Portal Link (optional)
          </span>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
            >
              link
            </span>
            <input
              type="text"
              value={portalUrl}
              onChange={(e) => onChangePortalUrl(e.target.value)}
              placeholder="https://tcs-careers-onboarding.xyz/verify-slot"
              autoComplete="off"
              className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-mono text-mono-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
            />
          </div>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-label text-label-md text-light-on-surface">
          Offer Letter or Chat Message
        </span>
        <textarea
          ref={textAreaRef}
          rows={5}
          value={offerText}
          onChange={(e) => onChangeOfferText(e.target.value)}
          placeholder="Paste any custom offer letter text, WhatsApp message, or Telegram pitch (or check just an email/URL/screenshot)..."
          className="w-full p-3 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
        />
      </label>

      {/* Multimodal Screenshot Upload */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span id="upload-label" className="font-label text-label-md text-light-on-surface">
            Offer Letter / Chat Screenshot (optional)
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="font-label text-label-sm text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded cursor-pointer whitespace-nowrap"
            >
              Browse Image
            </button>
            <button
              type="button"
              onClick={onLoadSampleImage}
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded cursor-pointer whitespace-nowrap"
            >
              Load Sample
            </button>
          </div>
        </div>

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFileSelected(e.dataTransfer.files?.[0]);
          }}
          role="button"
          tabIndex={0}
          aria-labelledby="upload-label"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className="border border-dashed border-light-outline rounded bg-light-surface-container-low px-3 py-2.5 flex items-center justify-between gap-gutter-sm hover:border-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0" aria-hidden="true">
              document_scanner
            </span>
            <p className="font-body text-body-sm text-light-on-surface truncate">{uploadStatus}</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Choose offer letter or chat screenshot image"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => onFileSelected(e.target.files?.[0])}
            className="sr-only"
          />
          {imageBase64 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClearImage();
              }}
              aria-label="Remove uploaded image"
              className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        {imageBase64 && (
          <div className="flex items-center gap-gutter-sm p-2 rounded bg-light-surface-container-low border border-light-outline-variant">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageBase64}
              alt="Uploaded offer letter preview"
              className="w-10 h-12 object-cover rounded-sm border border-light-outline-variant shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="font-label text-label-md text-light-on-surface truncate">{imageName}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                {decodedQrPayload
                  ? `QR decoded: ${decodedQrPayload.slice(0, 46)}`
                  : "Ready for Gemini Vision inspection"}
              </p>
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-3 py-2 rounded bg-light-error-container text-light-on-error-container text-body-sm font-medium border border-light-error/40"
        >
          {errorMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className="w-full inline-flex items-center justify-center gap-gutter-sm px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors cursor-pointer disabled:opacity-60"
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          {isLoading ? "sync" : "policy"}
        </span>
        <span>{isLoading ? "Running Forensic X-Ray..." : "Check This Offer"}</span>
      </button>
    </form>
  );
}
