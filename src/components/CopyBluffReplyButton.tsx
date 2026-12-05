"use client";

import { useState } from "react";

export function CopyBluffReplyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          navigator.clipboard.writeText(text).catch(() => {});
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
      className="px-3 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
    >
      {copied ? "Copied!" : "Copy Reply"}
    </button>
  );
}
