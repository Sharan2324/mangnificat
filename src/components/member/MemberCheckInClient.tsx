"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { ResponsiveTable, StatusBanner, apiFetch } from "@/components/admin/admin-ui";
import { formatIstDateTime } from "@/lib/format/date";

export interface CheckInEventOption {
  id: string;
  title: string;
  slug: string;
  startsAt: string;
  venue: string | null;
  _count: { registrations: number };
}

export interface CheckInRegistrationRow {
  id: string;
  eventId: string;
  status: "PENDING" | "CONFIRMED" | "WAITLISTED" | "CANCELLED" | "REJECTED";
  teamName: string | null;
  checkInCode: string;
  checkedInAt: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    studentIdentifier: string | null;
    department: string | null;
  };
  checkedInBy: { id: string; name: string } | null;
}

export function MemberCheckInClient({
  memberType,
  events,
  initialEventId,
  initialRegistrations,
}: {
  memberType: string;
  events: CheckInEventOption[];
  initialEventId: string;
  initialRegistrations: CheckInRegistrationRow[];
}) {
  const hydrated = useHydrated();
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [checkInCodeInput, setCheckInCodeInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canChangeStatus = memberType !== "VOLUNTEER";

  async function loadRoster(
    eventId = selectedEventId,
    nextStatus = statusFilter,
    nextSearch = search
  ) {
    if (!eventId) {
      setRegistrations([]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (nextStatus) qs.set("status", nextStatus);
      if (nextSearch.trim()) qs.set("search", nextSearch.trim());
      const qStr = qs.toString() ? `?${qs.toString()}` : "";
      const data = await apiFetch<{ registrations: CheckInRegistrationRow[] }>(
        `/api/club/events/${eventId}/registrations${qStr}`
      );
      setRegistrations(data.registrations);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load registrations roster"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCodeCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEventId || !checkInCodeInput.trim()) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await apiFetch<{
        registration: { checkInCode: string };
      }>("/api/club/check-in", {
        method: "POST",
        body: JSON.stringify({
          eventId: selectedEventId,
          checkInCode: checkInCodeInput.trim(),
          checkedIn: true,
        }),
      });
      setCheckInCodeInput("");
      await loadRoster();
      setSuccess(`Checked in attendee with code ${data.registration.checkInCode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCheckIn(row: CheckInRegistrationRow) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/club/check-in", {
        method: "POST",
        body: JSON.stringify({
          eventId: row.eventId,
          registrationId: row.id,
          checkedIn: !Boolean(row.checkedInAt),
        }),
      });
      await loadRoster();
      setSuccess(
        !row.checkedInAt
          ? `Checked in ${row.user.name}.`
          : `Reverted check-in for ${row.user.name}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-in update failed");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(
    row: CheckInRegistrationRow,
    status: "CONFIRMED" | "WAITLISTED" | "REJECTED"
  ) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/club/registrations/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadRoster();
      setSuccess(`Updated ${row.user.name} registration status to ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Registration Check-in Desk
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Verify participant check-in codes and manage attendance exclusively for events assigned to your check-in scope.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      {events.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700">
          You have no events assigned with registration check-in permission (`canManageRegistrations`).
        </div>
      ) : (
        <>
          <section
            aria-labelledby="checkin-filter-heading"
            className="grid gap-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2"
          >
            <h2 id="checkin-filter-heading" className="sr-only">
              Event selection and quick code check-in
            </h2>

            <div className="space-y-3">
              <div>
                <label htmlFor="ci-event" className="text-sm font-medium text-slate-900">
                  Assigned Event
                </label>
                <select
                  id="ci-event"
                  value={selectedEventId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedEventId(nextId);
                    loadRoster(nextId, statusFilter, search);
                  }}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev._count.registrations} regs)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ci-status" className="text-xs font-medium text-slate-800">
                    Filter status
                  </label>
                  <select
                    id="ci-status"
                    value={statusFilter}
                    onChange={(e) => {
                      const next = e.target.value;
                      setStatusFilter(next);
                      loadRoster(selectedEventId, next, search);
                    }}
                    className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">All statuses</option>
                    <option value="CONFIRMED">CONFIRMED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="WAITLISTED">WAITLISTED</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="ci-search" className="text-xs font-medium text-slate-800">
                    Search name / ID / code
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      id="ci-search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Student or code..."
                      className="form-control w-full rounded-md border border-slate-400 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => loadRoster(selectedEventId, statusFilter, search)}
                      className="min-h-12 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                    >
                      Find
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleCodeCheckIn}
              className="flex flex-col justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50/40 p-4"
            >
              <div>
                <label
                  htmlFor="ci-code"
                  className="text-sm font-semibold text-slate-900"
                >
                  Quick Check-in by Pass Code
                </label>
                <p className="text-xs text-slate-700">
                  Enter the attendee&apos;s unique registration check-in code (case-insensitive).
                </p>
                <input
                  id="ci-code"
                  required
                  disabled={!hydrated || busy}
                  value={checkInCodeInput}
                  onChange={(e) => setCheckInCodeInput(e.target.value)}
                  placeholder="e.g. A1B2C3D4"
                  className="form-control mt-2 w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-mono uppercase"
                />
              </div>
              <button
                type="submit"
                disabled={!hydrated || busy}
                className="inline-flex min-h-11 items-center justify-center rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
              >
                {busy ? "Checking in..." : "Check in by code"}
              </button>
            </form>
          </section>

          <ResponsiveTable
            caption={`Event Registrations (${registrations.length})`}
            rows={registrations}
            rowKey={(r) => r.id}
            emptyMessage="No registrations match the current filters."
            columns={[
              {
                key: "student",
                header: "Participant",
                render: (r) => (
                  <div>
                    <p className="font-semibold text-slate-900">{r.user.name}</p>
                    <p className="text-xs text-slate-600">
                      {r.user.studentIdentifier ?? r.user.email}
                      {r.teamName ? ` · Team: ${r.teamName}` : ""}
                    </p>
                  </div>
                ),
              },
              {
                key: "code",
                header: "Check-in Code",
                render: (r) => (
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-900">
                    {r.checkInCode}
                  </code>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (r) => (
                  <div>
                    <p className="font-semibold text-slate-900">{r.status}</p>
                    <p className="text-xs text-slate-600">
                      {r.checkedInAt
                        ? `Checked in (${formatIstDateTime(r.checkedInAt)})`
                        : "Not checked in"}
                    </p>
                  </div>
                ),
              },
              {
                key: "actions",
                header: "Desk Actions",
                render: (r) => (
                  <div className="flex flex-wrap gap-2">
                    {(!r.checkedInAt || canChangeStatus) &&
                      r.status !== "CANCELLED" &&
                      r.status !== "REJECTED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleCheckIn(r)}
                          className="min-h-11 rounded border border-emerald-400 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
                        >
                          {r.checkedInAt ? "Undo check-in" : "Check in"}
                        </button>
                      )}
                    {canChangeStatus && r.status !== "CONFIRMED" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => updateStatus(r, "CONFIRMED")}
                        className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        Confirm
                      </button>
                    )}
                    {canChangeStatus && r.status !== "WAITLISTED" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => updateStatus(r, "WAITLISTED")}
                        className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        Waitlist
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
