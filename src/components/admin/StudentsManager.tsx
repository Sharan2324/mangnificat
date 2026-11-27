"use client";

import { useState } from "react";
import { AdminInvitePanel } from "@/components/admin/AdminInvitePanel";
import { formatIstDateTime } from "@/lib/format/date";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface StudentRow {
  id: string;
  email: string;
  name: string;
  studentIdentifier: string | null;
  department: string | null;
  yearOfStudy: number | null;
  phone: string | null;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_SETUP";
  createdAt: string;
  _count: { registrations: number; participationRecords: number };
}

export interface InvitationRow {
  id: string;
  email: string;
  inviteeName: string | null;
  roleKey: string;
  status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
  emailStatus?: "PENDING" | "ACCEPTED_BY_PROVIDER" | "FAILED" | "RETRIED" | null;
  emailProviderId?: string | null;
  emailAttempts?: number;
  emailLastError?: string | null;
  expiresAt: string;
  createdAt: string;
}

export function StudentsManager({
  initialStudents,
  initialInvitations,
}: {
  initialStudents: StudentRow[];
  initialInvitations: InvitationRow[];
}) {
  const [students, setStudents] = useState(initialStudents);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [search, setSearch] = useState("");
  const [editStudent, setEditStudent] = useState<StudentRow | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<StudentRow | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<InvitationRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [editName, setEditName] = useState("");
  const [editIdentifier, setEditIdentifier] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editPhone, setEditPhone] = useState("");

  async function reload(searchQuery = search) {
    const qs = searchQuery.trim()
      ? `?search=${encodeURIComponent(searchQuery.trim())}`
      : "";
    const data = await apiFetch<{
      students: StudentRow[];
      invitations: InvitationRow[];
    }>(`/api/admin/students${qs}`);
    setStudents(data.students);
    setInvitations(data.invitations);
  }

  function startEdit(s: StudentRow) {
    setEditStudent(s);
    setEditName(s.name);
    setEditIdentifier(s.studentIdentifier ?? "");
    setEditDepartment(s.department ?? "");
    setEditYear(s.yearOfStudy ? String(s.yearOfStudy) : "");
    setEditPhone(s.phone ?? "");
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!editStudent) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/students/${editStudent.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName,
          studentIdentifier: editIdentifier.trim() || null,
          department: editDepartment.trim() || null,
          yearOfStudy: editYear ? Number(editYear) : null,
          phone: editPhone.trim() || null,
        }),
      });
      setEditStudent(null);
      await reload();
      setSuccess(`Updated student profile for ${editName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmStatusToggle() {
    if (!suspendTarget) return;
    const nextStatus =
      suspendTarget.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/users/${suspendTarget.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          reason:
            nextStatus === "SUSPENDED"
              ? "Suspended by administrator"
              : "Reactivated by administrator",
        }),
      });
      setSuccess(
        `${suspendTarget.name} is now ${nextStatus}.`
      );
      setSuspendTarget(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status change failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmRevokeInvite() {
    if (!revokeTarget) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/invitations/${revokeTarget.id}/revoke`, {
        method: "POST",
      });
      setSuccess(`Revoked invitation for ${revokeTarget.email}.`);
      setRevokeTarget(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke invite");
    } finally {
      setBusy(false);
    }
  }

  async function handleResendInvite(row: InvitationRow, forceRotate = false) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await apiFetch<{
        emailDelivery: {
          status: string;
          providerMessageId: string | null;
          errorMessage: string | null;
        };
      }>(`/api/admin/invitations/${row.id}/resend`, {
        method: "POST",
        body: JSON.stringify({ forceRotate }),
      });
      if (data.emailDelivery.status === "ACCEPTED_BY_PROVIDER") {
        setSuccess(
          `Resent invitation email to ${row.email} (accepted by Resend).`
        );
      } else {
        setError(
          `Rotated link for ${row.email}, but email failed: ${
            data.emailDelivery.errorMessage ?? "Provider error"
          }`
        );
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend invite");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Student & Invitation Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Manage registered student profiles, suspend or reactivate accounts, and issue or revoke controlled onboarding invitations.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <AdminInvitePanel onInvited={() => reload()} />

      {editStudent && (
        <section
          aria-labelledby="edit-student-heading"
          className="rounded-lg border border-emerald-300 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 id="edit-student-heading" className="text-lg font-semibold text-slate-900">
              Edit Student: {editStudent.email}
            </h2>
            <button
              type="button"
              onClick={() => setEditStudent(null)}
              className="min-h-11 rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="st-name" className="text-sm font-medium text-slate-900">
                Full name
              </label>
              <input
                id="st-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="st-id" className="text-sm font-medium text-slate-900">
                Student ID
              </label>
              <input
                id="st-id"
                value={editIdentifier}
                onChange={(e) => setEditIdentifier(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="st-dept" className="text-sm font-medium text-slate-900">
                Department
              </label>
              <input
                id="st-dept"
                value={editDepartment}
                onChange={(e) => setEditDepartment(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="st-year" className="text-sm font-medium text-slate-900">
                Year of study
              </label>
              <input
                id="st-year"
                type="number"
                min={1}
                max={8}
                value={editYear}
                onChange={(e) => setEditYear(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="st-phone" className="text-sm font-medium text-slate-900">
                Phone (optional)
              </label>
              <input
                id="st-phone"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                Save profile
              </button>
            </div>
          </form>
        </section>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          reload(search);
        }}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="min-w-[220px] flex-1">
          <label htmlFor="student-search" className="text-sm font-medium text-slate-900">
            Search students
          </label>
          <input
            id="student-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, email, student ID, or department"
            className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Search
        </button>
      </form>

      <ResponsiveTable
        caption={`Students (${students.length})`}
        rows={students}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "name",
            header: "Student",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.name}</p>
                <p className="text-xs text-slate-600">{row.email}</p>
              </div>
            ),
          },
          {
            key: "academic",
            header: "ID & Department",
            render: (row) => (
              <span>
                {row.studentIdentifier ?? "—"} / {row.department ?? "—"}{" "}
                {row.yearOfStudy ? `(Yr ${row.yearOfStudy})` : ""}
              </span>
            ),
          },
          {
            key: "activity",
            header: "Activity",
            render: (row) => (
              <span>
                {row._count.registrations} regs / {row._count.participationRecords} entries
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-900">
                {row.status}
              </span>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(row)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSuspendTarget(row)}
                  className={`min-h-11 rounded px-3 py-1 text-xs font-semibold ${
                    row.status === "SUSPENDED"
                      ? "bg-emerald-800 text-white hover:bg-emerald-900"
                      : "border border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                  }`}
                >
                  {row.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
                </button>
              </div>
            ),
          },
        ]}
      />

      <ResponsiveTable
        caption={`Issued Onboarding Invitations (${invitations.length})`}
        rows={invitations}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "email",
            header: "Invitee",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.email}</p>
                {row.inviteeName && (
                  <p className="text-xs text-slate-600">{row.inviteeName}</p>
                )}
              </div>
            ),
          },
          {
            key: "role",
            header: "Role",
            render: (row) => row.roleKey,
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <div className="space-y-0.5">
                <p className="font-medium text-slate-900">{row.status}</p>
                {row.emailStatus && (
                  <p className="text-xs text-slate-600">
                    Email:{" "}
                    {row.emailStatus === "ACCEPTED_BY_PROVIDER"
                      ? "Accepted by Resend"
                      : row.emailStatus === "FAILED"
                        ? "Failed"
                        : row.emailStatus}
                    {typeof row.emailAttempts === "number" && row.emailAttempts > 0
                      ? ` (${row.emailAttempts}x)`
                      : ""}
                  </p>
                )}
                {row.emailLastError && (
                  <p className="text-xs text-red-700">{row.emailLastError}</p>
                )}
              </div>
            ),
          },
          {
            key: "expires",
            header: "Expires",
            render: (row) => formatIstDateTime(row.expiresAt),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) =>
              row.status === "PENDING" || row.status === "EXPIRED" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleResendInvite(
                        row,
                        row.emailStatus === "ACCEPTED_BY_PROVIDER"
                      )
                    }
                    className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    {row.emailStatus === "FAILED" ? "Retry email" : "Resend"}
                  </button>
                  {row.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRevokeTarget(row)}
                      className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-xs text-slate-500">—</span>
              ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendTarget?.status === "SUSPENDED"
            ? "Reactivate account?"
            : "Suspend student account?"
        }
        description={
          suspendTarget?.status === "SUSPENDED"
            ? `Restore active access for ${suspendTarget?.email ?? ""}?`
            : `Suspending ${suspendTarget?.email ?? ""} immediately revokes all active login sessions.`
        }
        confirmLabel={
          suspendTarget?.status === "SUSPENDED" ? "Reactivate" : "Suspend account"
        }
        destructive={suspendTarget?.status !== "SUSPENDED"}
        busy={busy}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={confirmStatusToggle}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke pending invitation?"
        description={`Prevent ${revokeTarget?.email ?? ""} from activating using this invitation link?`}
        confirmLabel="Revoke invitation"
        destructive={true}
        busy={busy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={confirmRevokeInvite}
      />
    </div>
  );
}
