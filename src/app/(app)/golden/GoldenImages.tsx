"use client";

import { useState, type CSSProperties } from "react";

/**
 * GoldenImages — the image proof strip for the Golden Pipeline page (thumbnail +
 * cinematic stills). A responsive grid of /golden/<src> assets; click any tile
 * to open it full-size in a lightbox. Client component (needs the open-state +
 * click handlers) so it lives in its own file off the server-rendered page.
 */
export function GoldenImages({ images }: { images: { src: string; alt: string }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const current = images.find((i) => i.src === open);

  return (
    <>
      <div style={GRID}>
        {images.map((img) => (
          <button
            key={img.src}
            type="button"
            className="lift"
            onClick={() => setOpen(img.src)}
            aria-label={`Expand ${img.alt}`}
            style={TILE}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- static local proof asset */}
            <img src={`/golden/${img.src}`} alt={img.alt} loading="lazy" style={IMG} />
          </button>
        ))}
      </div>

      {current && (
        <div role="dialog" aria-modal="true" onClick={() => setOpen(null)} style={OVERLAY}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static local proof asset */}
          <img src={`/golden/${current.src}`} alt={current.alt} style={LIGHTBOX} />
        </div>
      )}
    </>
  );
}

const GRID: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
  gap: "0.5rem",
  marginTop: "0.9rem",
  paddingTop: "0.85rem",
  borderTop: "1px solid var(--color-border)",
};

const TILE: CSSProperties = {
  padding: 0,
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  overflow: "hidden",
  background: "var(--color-surface-solid)",
  cursor: "zoom-in",
  aspectRatio: "16 / 9",
  display: "block",
};

const IMG: CSSProperties = { width: "100%", height: "100%", objectFit: "cover", display: "block" };

const OVERLAY: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 50,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "2rem",
  background: "rgba(8,9,14,0.82)",
  backdropFilter: "blur(4px)",
  cursor: "zoom-out",
};

const LIGHTBOX: CSSProperties = {
  maxWidth: "92vw",
  maxHeight: "88vh",
  borderRadius: 10,
  boxShadow: "0 24px 90px rgba(0,0,0,0.6)",
};
