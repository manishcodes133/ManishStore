"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useCallback, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useDismissable } from "@/lib/use-dismissable";
import type { ProductImage } from "../../types";

/**
 * Main image with thumbnails (shown only when a product has several images), arrow-key
 * navigation and a full-screen view. Renders whatever images the product actually has.
 */
export function ProductGallery({ images, name }: { images: ProductImage[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const closeZoom = useCallback(() => setZoomed(false), []);
  useDismissable(zoomed, closeZoom);

  const count = images.length;
  const current = images[index];
  const step = (delta: number) => setIndex((i) => (i + delta + count) % count);

  if (!current) {
    return <div className="flex aspect-[5/4] items-center justify-center rounded-card border border-line bg-surface text-sm text-subtle">No image available</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        className="group relative aspect-[5/4] overflow-hidden rounded-card border border-line bg-surface"
        role="region"
        aria-roledescription="carousel"
        aria-label={`${name} images`}
        tabIndex={count > 1 ? 0 : undefined}
        onKeyDown={(e) => {
          if (count < 2) return;
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={current.url} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <Image
              src={current.url}
              alt={current.alt}
              fill
              sizes="(max-width: 1024px) 100vw, 58vw"
              loading={index === 0 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "high" : "auto"}
              className="object-contain p-8 sm:p-12"
            />
          </motion.div>
        </AnimatePresence>

        <div className="absolute top-4 right-4">
          <IconButton label="View full screen" className="bg-surface/90 shadow-card" onClick={() => setZoomed(true)}>
            <Expand className="size-4" aria-hidden />
          </IconButton>
        </div>

        {count > 1 && (
          <>
            <div className="absolute top-1/2 left-4 -translate-y-1/2">
              {/* Always visible on touch screens, where there is no hover; fades in on desktop. */}
              <IconButton label="Previous image" className="bg-surface/90 shadow-card transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100" onClick={() => step(-1)}>
                <ChevronLeft className="size-5" aria-hidden />
              </IconButton>
            </div>
            <div className="absolute top-1/2 right-4 -translate-y-1/2">
              <IconButton label="Next image" className="bg-surface/90 shadow-card transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100" onClick={() => step(1)}>
                <ChevronRight className="size-5" aria-hidden />
              </IconButton>
            </div>
            <p className="absolute bottom-4 left-4 rounded-pill bg-surface/90 px-2.5 py-1 text-xs font-medium tabular-nums">
              {index + 1} / {count}
            </p>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className="flex gap-3 overflow-x-auto pb-1" aria-label="Choose image">
          {images.map((image, i) => (
            <li key={image.url} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1}: ${image.alt}`}
                aria-current={i === index}
                className={cn(
                  "relative block size-20 overflow-hidden rounded-xl border bg-surface transition-[border-color,box-shadow]",
                  i === index ? "border-ink shadow-card" : "border-line hover:border-line-strong",
                )}
              >
                <Image src={image.url} alt="" fill sizes="80px" className="object-contain p-2" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>
        {zoomed && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${name}, full screen`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-surface"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="relative size-full max-h-[90dvh] max-w-[90vw]">
              <Image src={current.url} alt={current.alt} fill sizes="90vw" className="object-contain" />
            </div>
            <div className="absolute top-5 right-5">
              <IconButton label="Close full screen" className="bg-sunken" onClick={closeZoom} autoFocus>
                <X className="size-5" aria-hidden />
              </IconButton>
            </div>
            {count > 1 && (
              <>
                <div className="absolute left-5">
                  <IconButton label="Previous image" className="bg-sunken" onClick={() => step(-1)}>
                    <ChevronLeft className="size-5" aria-hidden />
                  </IconButton>
                </div>
                <div className="absolute right-5">
                  <IconButton label="Next image" className="bg-sunken" onClick={() => step(1)}>
                    <ChevronRight className="size-5" aria-hidden />
                  </IconButton>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
