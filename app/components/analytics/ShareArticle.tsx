"use client";

import { useState } from "react";

export default function ShareArticle({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function share() {
    const url = window.location.href;
    setError("");
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch (shareError) {
          if (typeof shareError === "object" && shareError !== null && "name" in shareError && shareError.name === "AbortError") return;
          // Fall back to copying when the native share sheet is unavailable.
        }
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Unable to share or copy the link. Please try again.");
    }
  }

  return (
    <>
      <button type="button" className="article-share" onClick={share} aria-live="polite">
        {copied ? "Link copied" : "Share / copy link ↗"}
      </button>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}
