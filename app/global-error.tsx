"use client";

import { useEffect, type CSSProperties } from "react";
import { noteBrowserError } from "./lib/browserErrors";

const button: CSSProperties = {
  display: "inline-flex",
  minHeight: 46,
  alignItems: "center",
  border: "1px solid #c8d5e0",
  borderRadius: 12,
  background: "#ffffff",
  padding: "0 20px",
  color: "#071f3c",
  cursor: "pointer",
  font: "inherit",
  fontWeight: 600,
  textDecoration: "none",
};

/**
 * The last resort, when not even the frame of the site can be shown. It brings
 * its own looks and says everything in both languages.
 */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    noteBrowserError(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          display: "grid",
          minHeight: "100dvh",
          boxSizing: "border-box",
          placeItems: "center",
          margin: 0,
          padding: 24,
          background: "#f5f8fb",
          color: "#10263f",
          font: "16px/1.6 system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <title>BlueDeck</title>
        <main style={{ maxWidth: 460 }}>
          <h1 style={{ margin: 0, fontSize: 24, lineHeight: 1.3 }}>
            BlueDeck could not be opened
          </h1>
          <p style={{ margin: "8px 0 0" }}>
            Something went wrong on our side. Please try again.
          </p>
          <p
            lang="tr"
            style={{ margin: "20px 0 0", fontSize: 20, fontWeight: 700 }}
          >
            BlueDeck açılamadı
          </p>
          <p lang="tr" style={{ margin: "8px 0 0" }}>
            Bizim tarafımızda bir sorun oluştu. Lütfen yeniden deneyin.
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 12,
              marginTop: 28,
            }}
          >
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                ...button,
                borderColor: "#052440",
                background: "#052440",
                color: "#ffffff",
              }}
            >
              Try again · Yeniden dene
            </button>
            {/* A whole new page: what is loaded now may be what is broken. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={button}>
              Home · Ana sayfa
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
