"use client";

import { useEffect, useState } from "react";

type Props = {
  orderId: string;
  imageStorageKeys: string[];
};

export function OrderImageGallery({ orderId, imageStorageKeys }: Props) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const close = () => setOpenIndex(null);
  const total = imageStorageKeys.length;
  const goPrev = () => setOpenIndex((i) => (i === null ? null : (i - 1 + total) % total));
  const goNext = () => setOpenIndex((i) => (i === null ? null : (i + 1) % total));

  // Keyboard: Esc closes, arrows navigate. Lock body scroll while open.
  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openIndex, total]);

  const srcFor = (key: string) =>
    `/api/public/website-order-request/${orderId}/image?key=${encodeURIComponent(key)}`;

  return (
    <>
      <div className="flex flex-wrap gap-2 sm:gap-3">
        {imageStorageKeys.map((key, i) => {
          const src = srcFor(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setOpenIndex(i)}
              title={`صورة ${i + 1} · Image ${i + 1}`}
              className="group relative block h-20 w-20 overflow-hidden rounded-2xl border border-[#e5e7eb] bg-[#f7f9fb] p-0 sm:h-24 sm:w-24"
            >
              <img
                src={src}
                alt={`Image ${i + 1}`}
                className="block h-full w-full object-cover transition-transform group-hover:scale-105"
              />
              <span className="absolute bottom-1 left-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0058ab] px-1.5 text-[10px] font-bold text-white shadow">
                {i + 1}
              </span>
            </button>
          );
        })}
      </div>

      {openIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          dir="ltr"
          onClick={close}
          className="fixed inset-0 z-[9999] flex items-center justify-center gap-3 bg-black/85 p-4 sm:gap-6 sm:p-8"
        >
          {/* Close X — top-right of viewport */}
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="fixed top-4 right-4 z-[10000] flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#003f7a] shadow-lg transition-transform hover:scale-110 sm:h-12 sm:w-12"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          {/* Image counter */}
          {total > 1 ? (
            <span className="fixed top-4 left-4 z-[10000] rounded-full bg-white/90 px-3 py-1.5 text-xs font-bold text-[#003f7a] shadow">
              {openIndex + 1} / {total}
            </span>
          ) : null}

          {/* Prev arrow — flex sibling, sits OUTSIDE the image's left edge */}
          {total > 1 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Previous image"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center bg-transparent text-white drop-shadow-lg transition-transform hover:scale-110 sm:h-12 sm:w-12"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          ) : null}

          {/* Image (stop click bubbling so clicking the image itself doesn't close) */}
          <img
            src={srcFor(imageStorageKeys[openIndex])}
            alt={`Image ${openIndex + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-full min-w-0 flex-shrink rounded-xl object-contain shadow-2xl"
          />

          {/* Next arrow — flex sibling, sits OUTSIDE the image's right edge */}
          {total > 1 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Next image"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center bg-transparent text-white drop-shadow-lg transition-transform hover:scale-110 sm:h-12 sm:w-12"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
