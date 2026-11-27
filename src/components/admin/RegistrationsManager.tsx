"use client";

import { useState } from "react";
import { formatIstDateTime } from "@/lib/format/date";
import { ResponsiveTable, StatusBanner, apiFetch } from "./admin-ui";

export interface RegistrationRow {
  id: string;
  eventId: string;
  userId: string;
  status: "PENDING" | "CONFIRMED" | "WAITLISTED" | "CANCELLED" | "REJECTED";
  teamName: string | null;
  checkInCode: string;
  checkedInAt: string | null;
  createdAt: string;
  event: { id: string; title: string; slug: string };
  user: {
    id: string;
    name: string;
    email: string;
    studentIdentifier: string | null;
    department: string | null;
  };
}

export function RegistrationsManager({
  initialRegistrations,
  events,
}: {
  initialRegistrations: RegistrationRow[];
  events: Array<{ id: string; title: string }>;
}) {
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [eventFilter, setEventFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function applyFilters(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (eventFilter) qs.set("eventId", eventFilter);
      if (statusFilter) qs.set("status", statusFilter);
      if (searchFilter.trim()) qs.set("search", searchFilter.trim());
      const data = await apiFetch<{ registrations: RegistrationRow[] }>(
        `/api/admin/registrations?${qs.toString()}`
      );
      setRegistrations(data.registrations);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load registrations"
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateRegistration(
    registrationId: string,
    patch: { status?: RegistrationRow["status"]; checkedIn?: boolean }
  ) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/registrations", {
        method: "PATCH",
        body: JSON.stringify({ registrationId, ...patch }),
      });
      await applyFilters();
      setSuccess("Registration updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update registration"
      );
    } finally {
      setBusy(false);
    }
  }

  const exportUrl = (() => {
    const qs = new URLSearchParams();
    if (eventFilter) qs.set("eventId", eventFilter);
    if (statusFilter) qs.set("status", statusFilter);
    const suffix = qs.toString();
    return suffix
      ? `/api/admin/registrations/export?${suffix}`
      : "/api/admin/registrations/export";
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Registration Management
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            Filter event registrations, approve/waitlist/reject entries, mark check-ins, and export sanitized CSV rosters.
          </p>
        </div>
        <a
          href={exportUrl}
          className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Export CSV
        </a>
      </div>

      <StatusBanner error={error} success={success} />

      <form
        onSubmit={applyFilters}
        className="grid gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-4"
      >
        <div>
          <label htmlFor="reg-event-filter" className="text-sm font-medium text-slate-900">
            Filter by event
          </label>
          <select
            id="reg-event-filter"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
          >
            <option value="">All events</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="reg-status-filter" className="text-sm font-medium text-slate-900">
            Filter by status
          </label>
          <select
            id="reg-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
          >
            <option value="">All statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="WAITLISTED">WAITLISTED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>

        <div>
          <label htmlFor="reg-search" className="text-sm font-medium text-slate-900">
            Search student or code
          </label>
          <input
            id="reg-search"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Name, email, or MAG-..."
            className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-slate-400 bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Apply filters
          </button>
        </div>
      </form>

      <ResponsiveTable
        caption={`Event Registrations (${registrations.length})`}
        rows={registrations}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "student",
            header: "Participant",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.user.name}</p>
                <p className="text-xs text-slate-600">{row.user.email}</p>
                {row.teamName && (
                  <p className="text-xs text-slate-700">Team: {row.teamName}</p>
                )}
              </div>
            ),
          },
          {
            key: "event",
            header: "Event",
            render: (row) => row.event.title,
          },
          {
            key: "code",
            header: "Check-in Code",
            render: (row) => (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-900">
                {row.checkInCode}
              </code>
            ),
          },
          {
            key: "status",
            header: "Status & Check-in",
            render: (row) => (
              <div className="space-y-1">
                <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-900">
                  {row.status}
                </span>
                <p className="text-xs text-slate-700">
                  {row.checkedInAt
                    ? `Checked in (${formatIstDateTime(row.checkedInAt)})`
                    : "Not checked in"}
                </p>
              </div>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                {row.status !== "CONFIRMED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      updateRegistration(row.id, { status: "CONFIRMED" })
                    }
                    className="min-h-11 rounded bg-emerald-800 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    Confirm
                  </button>
                )}
                {row.status !== "REJECTED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      updateRegistration(row.id, { status: "REJECTED" })
                    }
                    className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                  >
                    Reject
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    updateRegistration(row.id, {
                      checkedIn: !Boolean(row.checkedInAt),
                    })
                  }
                  className="min-h-11 rounded border border-slate-400 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  {row.checkedInAt ? "Undo check-in" : "Check in"}
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
