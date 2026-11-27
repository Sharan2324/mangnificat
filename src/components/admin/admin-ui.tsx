"use client";

import { useEffect, useId, useRef, useState } from "react";

export async function apiFetch<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("X-Requested-With", "fetch");
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    const detailsMsg = json?.error?.details
      ? ` (${JSON.stringify(json.error.details)})`
      : "";
    throw new Error(
      (json?.error?.message ?? `Request failed (${res.status})`) + detailsMsg
    );
  }

  return json.data as T;
}

export function StatusBanner({
  error,
  success,
}: {
  error: string | null;
  success: string | null;
}) {
  return (
    <div className="space-y-2">
      <div
        role={error ? "alert" : undefined}
        aria-live="assertive"
        className={
          error
            ? "rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-950"
            : "visually-hidden"
        }
      >
        {error ?? ""}
      </div>
      <div
        role={success ? "status" : undefined}
        aria-live="polite"
        className={
          success
            ? "rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
            : "visually-hidden"
        }
      >
        {success ?? ""}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  function handleClose() {
    if (dialogRef.current) {
      dialogRef.current.returnValue = "";
    }
    if (open) {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="w-full rounded-xl border border-slate-300 bg-white p-6 text-slate-900 shadow-2xl"
    >
      <h2 id={titleId} className="text-lg font-bold text-slate-900">
        {title}
      </h2>
      <p id={descId} className="mt-2 text-sm text-slate-700">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={onCancel}
          className="inline-flex min-h-11 items-center rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`inline-flex min-h-11 items-center rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
            destructive
              ? "bg-red-700 hover:bg-red-800"
              : "bg-slate-900 hover:bg-slate-800"
          }`}
        >
          {busy ? "Working..." : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
}

export function ResponsiveTable<T>({
  caption,
  rows,
  columns,
  rowKey,
  emptyMessage = "No records found.",
}: {
  caption: string;
  rows: T[];
  columns: readonly TableColumn<T>[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
}) {
  const captionId = useId();

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="admin-table-region"
    >
      <table className="admin-responsive-table">
        <caption id={captionId}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                data-label="Status"
                className="text-slate-600"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((col) => (
                  <td key={col.key} data-label={col.header}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export interface MediaAssetOption {
  id: string;
  originalFilename: string;
  mimeType: string;
  isPublic: boolean;
}

export function MediaUploadPicker({
  label,
  value,
  assets,
  onChange,
  onAssetUploaded,
  defaultPublic = true,
}: {
  label: string;
  value: string;
  assets: MediaAssetOption[];
  onChange: (mediaId: string) => void;
  onAssetUploaded: (asset: MediaAssetOption) => void;
  defaultPublic?: boolean;
}) {
  const selectId = useId();
  const fileId = useId();
  const altId = useId();
  const [altText, setAltText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (altText.trim()) {
        formData.append("altText", altText.trim());
      }
      formData.append("isPublic", defaultPublic ? "true" : "false");

      const data = await apiFetch<{ asset: MediaAssetOption }>("/api/media", {
        method: "POST",
        body: formData,
      });
      onAssetUploaded(data.asset);
      onChange(data.asset.id);
      setAltText("");
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Media upload failed"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={selectId} className="text-sm font-medium text-slate-900">
          {label}
        </label>
        <select
          id={selectId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="form-control w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900"
        >
          <option value="">None selected</option>
          {assets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.originalFilename} ({asset.mimeType})
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor={altId} className="text-xs font-medium text-slate-700">
            Alt text for new upload (optional)
          </label>
          <input
            id={altId}
            type="text"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Describe image for screen readers"
            className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>
        <div>
          <label htmlFor={fileId} className="text-xs font-medium text-slate-700">
            Upload new file (JPEG/PNG/WebP/PDF)
          </label>
          <input
            id={fileId}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={uploading}
            onChange={handleFileUpload}
            className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
          />
        </div>
      </div>

      {uploadError && (
        <p role="alert" className="text-xs font-medium text-red-800">
          {uploadError}
        </p>
      )}
    </div>
  );
}
