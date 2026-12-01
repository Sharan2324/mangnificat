"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Sparkles, X } from "lucide-react";
import { buildChristmasTreeLayout } from "@/lib/festival/gallery-tree";
import { useHydrated } from "@/lib/hooks/use-hydrated";

export interface PublicGalleryPhoto {
  id: string;
  title: string;
  caption: string | null;
  category: string | null;
  mediaAssetId: string;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: Date | string;
  altText: string;
  mimeType: string;
  event: {
    slug: string;
    title: string;
  } | null;
}

function GoldStarTopper() {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className="magnificat-star-twinkle mx-auto h-14 w-14 drop-shadow-[0_2px_10px_rgba(214,180,119,0.55)] sm:h-20 sm:w-20"
    >
      <polygon
        points="60,8 73,42 110,44 81,66 91,102 60,81 29,102 39,66 10,44 47,42"
        fill="none"
        stroke="#D6B477"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <polygon
        points="60,22 69,46 95,48 75,63 82,88 60,73 38,88 45,63 25,48 51,46"
        fill="none"
        stroke="#E8CEA0"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ApexWreathAccent() {
  return (
    <svg
      viewBox="0 0 140 24"
      aria-hidden="true"
      className="mx-auto mb-1 h-4 w-20 sm:w-24"
    >
      <path
        d="M12 18 Q38 4 70 12 Q102 4 128 18"
        fill="none"
        stroke="#1E5B3A"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="11" r="3" fill="#B91C1C" />
      <circle cx="70" cy="11" r="3.5" fill="#D6B477" />
      <circle cx="108" cy="11" r="3" fill="#B91C1C" />
    </svg>
  );
}

function PolaroidCard({
  item,
  rotationDeg,
  isApex,
  eager,
  compactMobile,
  imageFailed,
  onImageError,
  onOpen,
  buttonRef,
}: {
  item: PublicGalleryPhoto;
  rotationDeg: number;
  isApex: boolean;
  eager: boolean;
  compactMobile: boolean;
  imageFailed: boolean;
  onImageError: () => void;
  onOpen: () => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!imageFailed && img && img.complete && img.naturalWidth === 0) {
      onImageError();
    }
  }, [imageFailed, onImageError]);

  const widthClasses = isApex
    ? "w-28 sm:w-36 md:w-40"
    : compactMobile
      ? "w-[62px] sm:w-28 md:w-32 lg:w-36"
      : "w-24 sm:w-28 md:w-32 lg:w-36";

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onOpen}
      style={{ "--polaroid-tilt": `${rotationDeg}deg` } as React.CSSProperties}
      className={`magnificat-polaroid group relative z-30 flex shrink-0 flex-col rounded-sm p-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0] sm:p-2 ${widthClasses}`}
    >
      <span className="visually-hidden">Open photograph: </span>
      {isApex && <ApexWreathAccent />}

      <div className="relative aspect-square w-full overflow-hidden border border-[#DFC9AD] bg-[#290713]">
        {imageFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#F4E6D0] p-1 text-center text-[#54182F]">
            <ImageOff className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
            <span className="mt-1 hidden text-[10px] font-medium sm:inline">
              Unavailable
            </span>
          </div>
        ) : (
          <Image
            ref={imgRef}
            src={`/api/media/${item.mediaAssetId}`}
            alt={item.altText}
            width={320}
            height={320}
            unoptimized
            loading={eager ? "eager" : "lazy"}
            onError={onImageError}
            className="h-full w-full object-cover"
          />
        )}

        {item.isFeatured && (
          <span className="absolute top-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-[#54182F]/90 px-1.5 py-0.5 text-[9px] font-bold text-[#E8CEA0] shadow-sm sm:text-[10px]">
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            <span className="hidden sm:inline">Featured</span>
          </span>
        )}
      </div>

      <div className="pt-1.5 pb-0.5 text-center sm:pt-2 sm:pb-1">
        <span className="storybook-heading line-clamp-1 block text-[10px] font-bold text-[#2B151D] sm:text-xs">
          {item.title}
        </span>
      </div>
      {item.event && (
        <span className="visually-hidden"> ({item.event.title})</span>
      )}
    </button>
  );
}

export function ChristmasGalleryTree({
  items,
}: {
  items: PublicGalleryPhoto[];
}) {
  const hydrated = useHydrated();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});

  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const lastOpenedIdRef = useRef<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();

  const layout = buildChristmasTreeLayout(items);

  const markImageFailed = useCallback((id: string) => {
    setFailedIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const openLightbox = useCallback((index: number) => {
    const target = items[index];
    if (!target) return;
    lastOpenedIdRef.current = target.id;
    setActiveIndex(index);
  }, [items]);

  const closeLightbox = useCallback(() => {
    setActiveIndex(null);
  }, []);

  const showPrev = useCallback(() => {
    setActiveIndex((prev) => {
      if (prev === null || items.length === 0) return prev;
      return (prev - 1 + items.length) % items.length;
    });
  }, [items.length]);

  const showNext = useCallback(() => {
    setActiveIndex((prev) => {
      if (prev === null || items.length === 0) return prev;
      return (prev + 1) % items.length;
    });
  }, [items.length]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activeIndex !== null && !dialog.open) {
      dialog.showModal();
    } else if (activeIndex === null && dialog.open) {
      dialog.close();
      const openerId = lastOpenedIdRef.current;
      if (openerId) {
        buttonRefs.current.get(openerId)?.focus();
      }
    }
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        showPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        showNext();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, showPrev, showNext]);

  const activeItem = activeIndex !== null ? items[activeIndex] ?? null : null;

  return (
    <div className="space-y-8">
      <section
        aria-label="Christmas Photo Tree Archive"
        data-hydrated={hydrated ? "true" : "false"}
        className="magnificat-tree-stage relative overflow-hidden rounded-3xl border-2 border-[#D6B477]/75 px-3 py-8 text-center text-[#FDF8EE] shadow-xl sm:px-8 sm:py-12"
      >
        {/* Subtle Champagne Gold frame rule */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-2xl border border-[#D6B477]/30"
        />

        <div className="relative mx-auto max-w-4xl">
          <GoldStarTopper />

          {items.length === 0 ? (
            <div className="mx-auto mt-6 max-w-md space-y-4">
              {/* Decorative empty-tree Polaroid outline */}
              <div
                aria-hidden="true"
                className="mx-auto flex flex-col items-center gap-2 opacity-65"
              >
                <div className="h-14 w-12 -rotate-2 rounded-sm border border-dashed border-[#D6B477] bg-[#FDF8EE]/10" />
                <div className="flex gap-2">
                  <div className="h-14 w-12 -rotate-3 rounded-sm border border-dashed border-[#D6B477] bg-[#FDF8EE]/10" />
                  <div className="h-14 w-12 rotate-3 rounded-sm border border-dashed border-[#D6B477] bg-[#FDF8EE]/10" />
                </div>
                <div className="flex gap-2">
                  <div className="h-14 w-12 -rotate-2 rounded-sm border border-dashed border-[#D6B477] bg-[#FDF8EE]/10" />
                  <div className="h-14 w-12 rotate-1 rounded-sm border border-dashed border-[#D6B477] bg-[#FDF8EE]/10" />
                  <div className="h-14 w-12 -rotate-3 rounded-sm border border-dashed border-[#D6B477] bg-[#FDF8EE]/10" />
                </div>
              </div>
              <p className="storybook-sans rounded-xl border border-[#D6B477]/50 bg-[#3B0F20]/80 p-5 text-sm text-[#FDF8EE]">
                No approved public photographs match the current selection yet.
              </p>
            </div>
          ) : (
            <div
              role="region"
              aria-label={`Christmas photo tree displaying ${Math.min(items.length, 15)} framed photographs`}
              className="mt-4 flex flex-col items-center gap-2 sm:gap-3"
            >
              {layout.treeRows.map((row, rowIdx) => (
                <div
                  key={`tree-row-${rowIdx}`}
                  className="flex items-center justify-center gap-1.5 sm:gap-3.5 md:gap-4"
                >
                  {row.map((slot) => (
                    <PolaroidCard
                      key={slot.item.id}
                      item={slot.item}
                      rotationDeg={slot.rotationDeg}
                      isApex={slot.isApex}
                      eager={slot.globalIndex < 3}
                      compactMobile={row.length >= 4}
                      imageFailed={Boolean(failedIds[slot.item.id])}
                      onImageError={() => markImageFailed(slot.item.id)}
                      onOpen={() => openLightbox(slot.globalIndex)}
                      buttonRef={(el) => {
                        if (el) buttonRefs.current.set(slot.item.id, el);
                        else buttonRefs.current.delete(slot.item.id);
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Gold Christmas Greeting Beneath the Tree */}
          <div className="mt-8 space-y-1 sm:mt-10">
            <p className="storybook-sans text-xs font-semibold tracking-[0.3em] text-[#E8CEA0] uppercase sm:text-sm">
              Merry
            </p>
            <p className="storybook-script text-4xl leading-tight text-[#D6B477] sm:text-6xl">
              Christmas
            </p>
            <p className="storybook-sans text-xs font-semibold tracking-[0.22em] text-[#E8CEA0] uppercase sm:text-sm">
              &amp; Happy New Year
            </p>
            <p className="storybook-sans pt-2 text-xs text-[#FDF8EE]/85">
              Magnificat 2026 · Letters from Christmas
            </p>
          </div>
        </div>
      </section>

      {/* Overflow Scrapbook Shelf if >15 approved photos exist */}
      {layout.overflowItems.length > 0 && (
        <section
          aria-labelledby="more-scrapbook-heading"
          className="rounded-2xl border border-[#D6B477]/70 bg-[#54182F] p-6 text-[#FDF8EE] shadow-md"
        >
          <h2
            id="more-scrapbook-heading"
            className="storybook-heading text-2xl font-bold text-[#E8CEA0]"
          >
            Additional Scrapbook Photographs ({layout.overflowItems.length})
          </h2>
          <p className="storybook-sans mt-1 text-xs text-[#FDF8EE]/85">
            Select any Polaroid card to view it enlarged in the archive lightbox.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-4">
            {layout.overflowItems.map((slot) => (
              <PolaroidCard
                key={slot.item.id}
                item={slot.item}
                rotationDeg={slot.rotationDeg}
                isApex={false}
                eager={false}
                compactMobile={false}
                imageFailed={Boolean(failedIds[slot.item.id])}
                onImageError={() => markImageFailed(slot.item.id)}
                onOpen={() => openLightbox(slot.globalIndex)}
                buttonRef={(el) => {
                  if (el) buttonRefs.current.set(slot.item.id, el);
                  else buttonRefs.current.delete(slot.item.id);
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Accessible Photo Lightbox (<dialog>) */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-modal="true"
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closeLightbox();
          }
        }}
        onClose={closeLightbox}
        className="magnificat-lightbox overflow-hidden rounded-2xl border-2 border-[#D6B477] bg-[#FDF8EE] p-0 text-[#2B151D] shadow-2xl"
      >
        {activeItem && (
          <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[#D6B477]/60 bg-[#54182F] px-4 py-3 text-[#FDF8EE]">
              <p className="storybook-sans text-xs font-semibold tracking-wider text-[#E8CEA0] uppercase">
                Photograph {activeIndex! + 1} of {items.length}
              </p>
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close photograph viewer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#D6B477] bg-[#FDF8EE] px-3 text-xs font-bold text-[#54182F] hover:bg-[#F7ECDC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <div
              className="flex-1 overflow-y-auto p-4 sm:p-6"
              onTouchStart={(e) => {
                const touch = e.changedTouches[0];
                if (!touch) return;
                touchStartRef.current = { x: touch.clientX, y: touch.clientY };
              }}
              onTouchEnd={(e) => {
                const start = touchStartRef.current;
                const touch = e.changedTouches[0];
                touchStartRef.current = null;
                if (!start || !touch || items.length < 2) return;
                const dx = touch.clientX - start.x;
                const dy = touch.clientY - start.y;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
                  if (dx < 0) showNext();
                  else showPrev();
                }
              }}
            >
              {/* Straightened Polaroid container (no rotation) preserving aspect ratio */}
              <div className="mx-auto w-fit max-w-full rounded-sm border border-[#DFC9AD] bg-[#FAF5EC] p-3 shadow-md sm:p-4">
                {failedIds[activeItem.id] ? (
                  <div className="flex min-h-48 min-w-60 flex-col items-center justify-center rounded border border-dashed border-[#A66C78] bg-[#F7ECDC] px-6 py-8 text-center text-[#54182F]">
                    <ImageOff className="h-8 w-8" aria-hidden="true" />
                    <p className="storybook-sans mt-2 text-sm font-semibold">
                      Photograph could not be loaded right now.
                    </p>
                  </div>
                ) : (
                  <Image
                    src={`/api/media/${activeItem.mediaAssetId}`}
                    alt={activeItem.altText}
                    width={960}
                    height={720}
                    unoptimized
                    loading="eager"
                    onError={() => markImageFailed(activeItem.id)}
                    className="mx-auto h-auto max-h-[54dvh] w-auto max-w-full object-contain"
                  />
                )}
              </div>

              <div className="mt-4 space-y-2 text-left">
                <div className="storybook-sans flex flex-wrap items-center gap-2 text-xs">
                  {activeItem.isFeatured && (
                    <span className="rounded-full bg-[#54182F] px-2.5 py-0.5 font-semibold text-[#E8CEA0]">
                      Featured Memory
                    </span>
                  )}
                  {activeItem.category && (
                    <span className="rounded-full border border-[#A66C78] bg-[#F7ECDC] px-2.5 py-0.5 font-medium text-[#54182F]">
                      {activeItem.category}
                    </span>
                  )}
                  {activeItem.event && (
                    <Link
                      href="/events/calendar"
                      className="inline-flex min-h-11 items-center font-semibold text-[#54182F] underline hover:text-[#7E2346]"
                    >
                      Event: {activeItem.event.title} · Open Advent Calendar
                    </Link>
                  )}
                </div>

                <h3
                  id={titleId}
                  className="storybook-heading text-xl font-bold text-[#54182F] sm:text-2xl"
                >
                  {activeItem.title}
                </h3>

                {activeItem.caption && (
                  <p className="storybook-sans storybook-prose text-sm text-[#3E242E]">
                    {activeItem.caption}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFC9AD] bg-[#F7ECDC] px-4 py-3">
              <button
                type="button"
                disabled={items.length <= 1}
                onClick={showPrev}
                aria-label="Previous photograph"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#54182F] bg-[#FDF8EE] px-4 text-xs font-bold text-[#54182F] hover:bg-[#E8CEA0] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <span className="storybook-sans hidden text-xs text-[#5E3A47] sm:inline">
                Use Left/Right arrow keys or Escape to close
              </span>

              <button
                type="button"
                disabled={items.length <= 1}
                onClick={showNext}
                aria-label="Next photograph"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#54182F] bg-[#54182F] px-4 text-xs font-bold text-[#FDF8EE] hover:bg-[#6E223F] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
