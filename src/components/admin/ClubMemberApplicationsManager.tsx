"use client";

import { useState } from "react";
import { formatIstDateTime } from "@/lib/format/date";
import { apiFetch } from "@/components/admin/admin-ui";

interface Application {
  id: string;
  name: string;
  email: string;
  submittedAt: string;
}

export function ClubMemberApplicationsManager({
  initialApplications,
}: {
  initialApplications: Application[];
}) {
  const [applications, setApplications] = useState(initialApplications);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function review(applicationId: string, decision: "APPROVE" | "REJECT") {
    setBusyId(applicationId);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/club-member-applications", {
        method: "PATCH",
        body: JSON.stringify({ applicationId, decision }),
      });
      setApplications((current) => current.filter((item) => item.id !== applicationId));
      setSuccess(decision === "APPROVE" ? "Member approved and account activated." : "Application rejected.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not review application.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="winter-glass-panel space-y-5 rounded-2xl p-5 sm:p-7" aria-labelledby="member-applications-heading">
      <div>
        <p className="portal-eyebrow">People &amp; Access</p>
        <h1 id="member-applications-heading" className="portal-title">Club Member Applications</h1>
        <p className="portal-subtitle mt-1">Review membership before an account is activated.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">{success}</p>}
      {applications.length === 0 ? (
        <p className="rounded-xl border border-[#dfc99f] bg-white/70 p-5 text-sm text-[#684b52]">There are no applications waiting for review.</p>
      ) : (
        <ul className="space-y-3">
          {applications.map((application) => (
            <li key={application.id} className="winter-glass-card flex flex-col gap-4 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-[#481b2b]">{application.name}</h2>
                <p className="text-sm text-[#684b52]">{application.email}</p>
                <p className="mt-1 text-xs text-[#765a5e]">Submitted {formatIstDateTime(application.submittedAt)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busyId !== null} onClick={() => review(application.id, "APPROVE")} className="portal-action min-h-11 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60">
                  {busyId === application.id ? "Saving..." : "Approve member"}
                </button>
                <button type="button" disabled={busyId !== null} onClick={() => review(application.id, "REJECT")} className="min-h-11 rounded-xl border border-red-300 bg-white/80 px-4 py-2 text-sm font-semibold text-red-900 hover:bg-red-50 disabled:opacity-60">
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
