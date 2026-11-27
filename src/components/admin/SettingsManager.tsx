"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { ResponsiveTable, StatusBanner, apiFetch } from "./admin-ui";

export interface PlatformSettingRow {
  key: string;
  value: unknown;
  category: string;
  isPublic: boolean;
  description: string | null;
  updatedAt: string;
}

export function SettingsManager({
  initialSettings,
}: {
  initialSettings: PlatformSettingRow[];
}) {
  const hydrated = useHydrated();
  const [settings, setSettings] = useState(initialSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [key, setKey] = useState("event.festival_dates");
  const [category, setCategory] = useState("general");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [valueJson, setValueJson] = useState(
    '{\n  "startDate": "2026-12-01",\n  "endDate": "2026-12-12"\n}'
  );

  async function reload() {
    const data = await apiFetch<{ settings: PlatformSettingRow[] }>(
      "/api/admin/settings"
    );
    setSettings(data.settings);
  }

  function loadIntoForm(row: PlatformSettingRow) {
    setKey(row.key);
    setCategory(row.category);
    setDescription(row.description ?? "");
    setIsPublic(row.isPublic);
    setValueJson(JSON.stringify(row.value, null, 2));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);

    let parsedValue: Record<string, unknown>;
    try {
      const parsed = JSON.parse(valueJson);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Setting value must be a valid JSON object");
      }
      parsedValue = parsed as Record<string, unknown>;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON value");
      setBusy(false);
      return;
    }

    try {
      await apiFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          key,
          category,
          description: description.trim() || null,
          isPublic,
          value: parsedValue,
        }),
      });
      await reload();
      setSuccess(`Saved setting "${key}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save setting");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Platform Settings</h1>
        <p className="mt-1 text-sm text-slate-700">
          Inspect and update structured platform configuration keys in the database.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="settings-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="settings-form-heading" className="text-lg font-semibold text-slate-900">
          Create or Update Setting
        </h2>
        <form onSubmit={handleSave} className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="set-key" className="text-sm font-medium text-slate-900">
              Setting key
            </label>
            <input
              id="set-key"
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="set-category" className="text-sm font-medium text-slate-900">
              Category
            </label>
            <input
              id="set-category"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-desc" className="text-sm font-medium text-slate-900">
              Description (optional)
            </label>
            <input
              id="set-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-json" className="text-sm font-medium text-slate-900">
              JSON object value
            </label>
            <textarea
              id="set-json"
              required
              rows={4}
              value={valueJson}
              onChange={(e) => setValueJson(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-3 md:col-span-2">
            <input
              id="set-public"
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="set-public" className="text-sm font-medium text-slate-900">
              Readable via public configuration projection
            </label>
          </div>
          <div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Save setting
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Configured Settings (${settings.length})`}
        rows={settings}
        rowKey={(row) => row.key}
        columns={[
          {
            key: "key",
            header: "Key & Category",
            render: (row) => (
              <div>
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-900">
                  {row.key}
                </code>
                <p className="text-xs text-slate-600">
                  {row.category} · {row.isPublic ? "Public" : "Private"}
                </p>
              </div>
            ),
          },
          {
            key: "value",
            header: "Value",
            render: (row) => (
              <pre className="whitespace-pre-wrap break-all text-xs text-slate-800">
                {JSON.stringify(row.value)}
              </pre>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <button
                type="button"
                onClick={() => loadIntoForm(row)}
                className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
              >
                Edit
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}
