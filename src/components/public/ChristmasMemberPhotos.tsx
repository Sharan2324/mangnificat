"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Camera, Upload, X } from "lucide-react";
import { buildChristmasTreeLayout } from "@/lib/festival/gallery-tree";
import type { PublicGalleryPhoto } from "./ChristmasGalleryTree";

export function ChristmasMemberPhotos({
  initialItems,
  initialCount,
  limit,
}: {
  initialItems: PublicGalleryPhoto[];
  initialCount: number;
  limit: number;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [count, setCount] = useState(initialCount);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [titles, setTitles] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const remaining = Math.max(0, limit - count);
  const activeItem = activeIndex === null ? null : items[activeIndex] ?? null;
  const layout = buildChristmasTreeLayout(items);

  function photoCard(item: PublicGalleryPhoto, index: number, rotation: number, isApex: boolean) {
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => openPhoto(index)}
        aria-label={`Open photo ${index + 1}: ${item.altText}`}
        className={`group relative flex shrink-0 flex-col rounded-sm border border-[#D6B477] bg-[#FFF9EA] p-1.5 pb-3 text-left shadow-[0_8px_20px_rgba(45,16,21,0.28)] transition duration-200 hover:z-10 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8CEA0] ${isApex ? "w-[clamp(2.8rem,15vw,5.75rem)] sm:w-32 md:w-36" : "w-[clamp(2.8rem,15vw,5.75rem)] sm:w-24 md:w-28 lg:w-32"}`}
        style={{ transform: `rotate(${rotation}deg)` }}
      >
        <span className="relative block aspect-square w-full overflow-hidden border border-[#D7C29F] bg-[#301018]">
          <Image src={`/api/media/${item.mediaAssetId}`} alt={item.altText} fill unoptimized sizes="(max-width: 640px) 25vw, 140px" className="object-cover transition duration-300 group-hover:scale-105" />
        </span>
        {item.title !== "Christmas photo" && (
          <span className="storybook-heading mt-1.5 block truncate text-center text-[10px] font-semibold text-[#54182F] sm:text-xs">{item.title}</span>
        )}
      </button>
    );
  }

  function openPhoto(index: number) {
    setActiveIndex(index);
    requestAnimationFrame(() => {
      if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
    });
  }

  function closePhoto() {
    dialogRef.current?.close();
    setActiveIndex(null);
  }

  async function uploadPhotos(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!selectedFiles.length || selectedFiles.length > remaining) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const form = new FormData();
      selectedFiles.forEach((file, index) => {
        form.append("photos", file);
        form.append("titles", titles[index] ?? "");
      });
      const response = await fetch("/api/gallery/christmas-photos", {
        method: "POST",
        headers: { "X-Requested-With": "fetch" },
        body: form,
      });
      const payload = await response.json();
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error?.message ?? `Upload failed (${response.status})`);
      }
      const result = payload.data as { count: number };
      setCount(result.count);
      setSelectedFiles([]);
      setTitles([]);
      const input = formElement.querySelector<HTMLInputElement>('input[type="file"]');
      if (input) input.value = "";
      setSuccess("Your photos have been added to the Christmas collection.");
      router.refresh();
      const refresh = await fetch("/api/gallery/christmas-photos", {
        headers: { "X-Requested-With": "fetch" },
      });
      const refreshPayload = await refresh.json();
      if (!refresh.ok || !refreshPayload?.ok) {
        throw new Error(refreshPayload?.error?.message ?? `Could not refresh photos (${refresh.status})`);
      }
      const updated = refreshPayload.data as { items: PublicGalleryPhoto[]; count: number };
      setItems(updated.items);
      setCount(updated.count);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload these photos.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-2xl border border-[#D6B477] bg-[#FDF8EE]/95 p-5 shadow-xl backdrop-blur-md sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="storybook-sans text-xs font-bold tracking-[0.2em] text-[#8A5A21] uppercase">
              Letters from Christmas · Shared moments
            </p>
            <h1 className="storybook-heading mt-2 text-3xl font-bold text-[#54182F] sm:text-4xl">
              Christmas Photo Collection
            </h1>
            <p className="storybook-sans mt-2 text-sm leading-6 text-[#49343A]">
              Add up to {limit} photos to the club collection. Tap any photograph to see it in the Magnificat Christmas frame.
            </p>
          </div>
          <div className="min-w-48 rounded-xl border border-[#D6B477]/80 bg-[#FFF9EC] px-4 py-3 text-sm text-[#54182F]">
            <span className="block text-xs font-bold tracking-wide text-[#8A5A21] uppercase">Your photo allowance</span>
            <span className="storybook-heading mt-1 block text-2xl font-bold">{count} / {limit}</span>
            <span>{remaining ? `${remaining} ${remaining === 1 ? "photo" : "photos"} remaining` : "You have added all your photos"}</span>
          </div>
        </div>

        <form onSubmit={uploadPhotos} className="mt-6 grid gap-3 rounded-xl border border-[#D8BE98] bg-white/80 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label htmlFor="christmas-member-photos" className="storybook-sans block text-sm font-semibold text-[#3E242E]">
              Choose photos
            </label>
            <input
              id="christmas-member-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              disabled={busy || remaining === 0}
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                setError(files.length > remaining ? `You can select up to ${remaining} more photos.` : null);
                const nextFiles = files.slice(0, remaining);
                setSelectedFiles(nextFiles);
                setTitles(nextFiles.map(() => ""));
              }}
              className="storybook-sans mt-2 block min-h-11 w-full rounded-lg border border-[#C9B18D] bg-[#FFFDF8] px-3 py-2 text-sm text-[#3E242E] file:mr-3 file:rounded-md file:border-0 file:bg-[#F2E5CF] file:px-3 file:py-1.5 file:font-semibold file:text-[#54182F]"
            />
            <p className="storybook-sans mt-1 text-xs text-[#6B555B]">Image files only. Each person can add up to {limit} photos.</p>
            {selectedFiles.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {selectedFiles.map((file, index) => (
                  <div key={`${file.name}-${index}`}>
                    <label htmlFor={`christmas-photo-title-${index}`} className="storybook-sans block text-sm font-semibold text-[#3E242E]">
                      Photo {index + 1} title <span className="font-normal text-[#6B555B]">(optional)</span>
                    </label>
                    <input
                      id={`christmas-photo-title-${index}`}
                      type="text"
                      maxLength={120}
                      value={titles[index] ?? ""}
                      onChange={(event) => setTitles((current) => current.map((title, titleIndex) => titleIndex === index ? event.target.value : title))}
                      placeholder="Add a short title, or leave blank"
                      className="storybook-sans mt-1 min-h-11 w-full rounded-lg border border-[#C9B18D] bg-[#FFFDF8] px-3 py-2 text-sm text-[#3E242E] placeholder:text-[#8A777A]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={busy || remaining === 0 || selectedFiles.length === 0 || selectedFiles.length > remaining}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#8E1B2D] px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-[#6C1425] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload aria-hidden="true" className="h-4 w-4" />
            {busy ? "Adding photos…" : `Add ${selectedFiles.length || "photos"}`}
          </button>
        </form>
        {error && <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}
        {success && <p role="status" className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{success}</p>}
      </section>

      {items.length ? (
        <>
          <section aria-label="Christmas member photo tree" className="magnificat-tree-stage relative overflow-hidden rounded-3xl border-2 border-[#D6B477]/75 px-3 py-8 text-center text-[#FDF8EE] shadow-xl sm:px-8 sm:py-12">
            <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-2xl border border-[#D6B477]/30" />
            <div className="relative mx-auto max-w-5xl">
              <svg viewBox="0 0 120 120" aria-hidden="true" className="magnificat-star-twinkle mx-auto h-14 w-14 drop-shadow-[0_2px_10px_rgba(214,180,119,0.55)] sm:h-20 sm:w-20">
                <polygon points="60,8 73,42 110,44 81,66 91,102 60,81 29,102 39,66 10,44 47,42" fill="none" stroke="#D6B477" strokeWidth="3.2" strokeLinejoin="round" />
                <polygon points="60,22 69,46 95,48 75,63 82,88 60,73 38,88 45,63 25,48 51,46" fill="none" stroke="#E8CEA0" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <div role="region" aria-label={`Christmas photo tree displaying ${Math.min(items.length, 15)} framed photographs`} className="mt-4 flex flex-col items-center gap-2 sm:gap-3">
                {layout.treeRows.map((row, rowIndex) => (
                  <div key={rowIndex} className="flex items-center justify-center gap-1.5 sm:gap-3.5 md:gap-4">
                    {row.map((slot) => photoCard(slot.item, slot.globalIndex, slot.rotationDeg, slot.isApex))}
                  </div>
                ))}
              </div>
              <div className="mt-8 space-y-1 sm:mt-10">
                <p className="storybook-sans text-xs font-semibold tracking-[0.3em] text-[#E8CEA0] uppercase sm:text-sm">Merry</p>
                <p className="storybook-script text-4xl leading-tight text-[#D6B477] sm:text-6xl">Christmas</p>
                <p className="storybook-sans text-xs font-semibold tracking-[0.22em] text-[#E8CEA0] uppercase sm:text-sm">&amp; Happy New Year</p>
                <p className="storybook-sans pt-2 text-xs text-[#FDF8EE]/85">Magnificat 2026 · Letters from Christmas</p>
              </div>
            </div>
          </section>
          {layout.overflowItems.length > 0 && (
            <section aria-label="Additional Christmas member photos" className="rounded-2xl border border-[#D6B477]/70 bg-[#54182F] p-5 text-[#FDF8EE] shadow-md sm:p-6">
              <h2 className="storybook-heading text-xl font-bold text-[#E8CEA0]">More shared moments ({layout.overflowItems.length})</h2>
              <div className="mt-5 flex flex-wrap justify-center gap-4">
                {layout.overflowItems.map((slot) => photoCard(slot.item, slot.globalIndex, slot.rotationDeg, false))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-[#D6B477] bg-[#FDF8EE]/95 px-6 py-14 text-center shadow-lg backdrop-blur-sm">
          <Camera className="mx-auto h-10 w-10 text-[#8E1B2D]" aria-hidden="true" />
          <h2 className="storybook-heading mt-3 text-2xl font-bold text-[#54182F]">The first memories are waiting</h2>
          <p className="storybook-sans mt-2 text-sm text-[#49343A]">Add a Christmas photo and start the collection.</p>
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-label="Magnificat Christmas photo"
        onCancel={(event) => { event.preventDefault(); closePhoto(); }}
        onClick={(event) => { if (event.target === dialogRef.current) closePhoto(); }}
        className="fixed inset-0 m-auto max-h-[95dvh] w-fit max-w-none overflow-visible border-0 bg-transparent p-0 text-[#321018] backdrop:bg-[#17040B]/85"
      >
        {activeItem && (
          <div className="relative aspect-[9/16] w-[min(92vw,53.4dvh,520px)] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
            <Image
              src="/images/magnificat-letters-christmas-frame.jpeg"
              alt=""
              fill
              priority
              unoptimized
              sizes="(max-width: 640px) 92vw, 520px"
              className="pointer-events-none absolute inset-0 z-0 h-full w-full object-contain"
            />
            <div
              className="absolute z-[1]"
              style={{ left: "16.2%", top: "34.1%", width: "68%", height: "43%" }}
            >
              <Image
                src={`/api/media/${activeItem.mediaAssetId}`}
                alt={activeItem.altText}
                fill
                unoptimized
                sizes="(max-width: 640px) 64vw, 360px"
                className="h-full w-full object-contain"
              />
            </div>
            <button type="button" onClick={closePhoto} aria-label="Close photo" className="absolute top-[3.5%] right-[6.5%] z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#8D542B] bg-[#FFF8E9]/95 text-[#54182F] shadow hover:bg-white sm:h-12 sm:w-12">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
