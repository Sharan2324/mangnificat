"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface ClubRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  isOrganizingClub?: boolean;
  _count: { memberships: number; events: number };
}

export interface MembershipRow {
  id: string;
  clubId: string;
  userId: string;
  memberType: "REPRESENTATIVE" | "ORGANIZING_TEAM" | "VOLUNTEER";
  title: string | null;
  isActive: boolean;
  club: { id: string; name: string; slug: string };
  user: { id: string; name: string; email: string; status: string };
  responsibilities: Array<{
    id: string;
    code: string;
    label: string;
    notes: string | null;
  }>;
  eventAssignments: Array<{
    id: string;
    responsibility: string;
    event: { id: string; title: string };
  }>;
}

export function ClubMembersManager({
  initialClubs,
  initialMemberships,
  allUsers,
}: {
  initialClubs: ClubRow[];
  initialMemberships: MembershipRow[];
  allUsers: Array<{ id: string; label: string }>;
}) {
  const hydrated = useHydrated();
  const [clubs, setClubs] = useState(initialClubs);
  const [memberships, setMemberships] = useState(initialMemberships);
  const [removeTarget, setRemoveTarget] = useState<MembershipRow | null>(null);
  const [removeRespTarget, setRemoveRespTarget] = useState<{
    id: string;
    label: string;
    memberName: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [clubSlug, setClubSlug] = useState("");
  const [clubName, setClubName] = useState("");
  const [clubDesc, setClubDesc] = useState("");

  const activeOrganizingClub = clubs.find((c) => c.isOrganizingClub && c.isActive);
  const [memClubId, setMemClubId] = useState(activeOrganizingClub?.id ?? "");
  const [memUserId, setMemUserId] = useState("");
  const [memType, setMemType] =
    useState<MembershipRow["memberType"]>("ORGANIZING_TEAM");
  const [memTitle, setMemTitle] = useState("");

  const [respMembershipId, setRespMembershipId] = useState("");
  const [respCode, setRespCode] = useState("");
  const [respLabel, setRespLabel] = useState("");
  const [respNotes, setRespNotes] = useState("");

  async function reload() {
    const data = await apiFetch<{
      clubs: ClubRow[];
      memberships: MembershipRow[];
    }>("/api/admin/clubs");
    setClubs(data.clubs);
    setMemberships(data.memberships);
  }

  async function handleCreateClub(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/clubs", {
        method: "POST",
        body: JSON.stringify({
          slug: clubSlug,
          name: clubName,
          description: clubDesc.trim() || null,
          isOrganizingClub: true,
          isActive: true,
        }),
      });
      setClubSlug("");
      setClubName("");
      setClubDesc("");
      await reload();
      setSuccess(`Configured "${clubName}" as the single Organizing Club.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create club");
    } finally {
      setBusy(false);
    }
  }

  async function toggleClubActive(club: ClubRow) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/clubs/${club.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !club.isActive }),
      });
      await reload();
      setSuccess(`Club "${club.name}" updated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update club");
    } finally {
      setBusy(false);
    }
  }

  async function setOrganizingClub(club: ClubRow) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/clubs/${club.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isOrganizingClub: true, isActive: true }),
      });
      await reload();
      setSuccess(`Set "${club.name}" as the single Organizing Club.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to designate club");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMembership(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/clubs/memberships", {
        method: "POST",
        body: JSON.stringify({
          clubId: memClubId,
          userId: memUserId,
          memberType: memType,
          title: memTitle.trim() || null,
        }),
      });
      setMemTitle("");
      await reload();
      setSuccess("Club membership saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save club membership"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAddResponsibility(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/clubs/responsibilities", {
        method: "POST",
        body: JSON.stringify({
          clubMembershipId: respMembershipId,
          code: respCode,
          label: respLabel,
          notes: respNotes.trim() || null,
        }),
      });
      setRespCode("");
      setRespLabel("");
      setRespNotes("");
      await reload();
      setSuccess("Assigned responsibility to club member.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add responsibility"
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteResponsibility() {
    if (!removeRespTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/admin/clubs/responsibilities", {
        method: "DELETE",
        body: JSON.stringify({ responsibilityId: removeRespTarget.id }),
      });
      setRemoveRespTarget(null);
      await reload();
      setSuccess("Responsibility removed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove responsibility"
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemoveMembership() {
    if (!removeTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/admin/clubs/memberships", {
        method: "DELETE",
        body: JSON.stringify({ membershipId: removeTarget.id }),
      });
      setRemoveTarget(null);
      await reload();
      setSuccess("Club membership removed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove membership"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Organizing Club & Member Responsibilities
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Manage the single Magnificate Organizing Club, assign representatives and volunteers, and grant scoped responsibilities.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="create-club-heading"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="create-club-heading" className="text-lg font-semibold text-slate-900">
            Create Organizing Club
          </h2>
          <form onSubmit={handleCreateClub} className="mt-4 space-y-3">
            <div>
              <label htmlFor="club-name" className="text-sm font-medium text-slate-900">
                Club name
              </label>
              <input
                id="club-name"
                required
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="club-slug" className="text-sm font-medium text-slate-900">
                Slug (kebab-case)
              </label>
              <input
                id="club-slug"
                required
                value={clubSlug}
                onChange={(e) => setClubSlug(e.target.value)}
                placeholder="music-ministry"
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="club-desc" className="text-sm font-medium text-slate-900">
                Description (optional)
              </label>
              <textarea
                id="club-desc"
                rows={2}
                value={clubDesc}
                onChange={(e) => setClubDesc(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Create club
            </button>
          </form>
        </section>

        <section
          aria-labelledby="assign-mem-heading"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="assign-mem-heading" className="text-lg font-semibold text-slate-900">
            Assign User to Club
          </h2>
          <form onSubmit={handleAddMembership} className="mt-4 space-y-3">
            <div>
              <label htmlFor="mem-club" className="text-sm font-medium text-slate-900">
                Club
              </label>
              <select
                id="mem-club"
                required
                value={memClubId}
                onChange={(e) => setMemClubId(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
              >
                <option value="">Select active organizing club...</option>
                {clubs
                  .filter((c) => c.isOrganizingClub && c.isActive)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="mem-user" className="text-sm font-medium text-slate-900">
                Member user
              </label>
              <select
                id="mem-user"
                required
                value={memUserId}
                onChange={(e) => setMemUserId(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
              >
                <option value="">Select user...</option>
                {allUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mem-type" className="text-sm font-medium text-slate-900">
                  Member tier
                </label>
                <select
                  id="mem-type"
                  value={memType}
                  onChange={(e) =>
                    setMemType(e.target.value as MembershipRow["memberType"])
                  }
                  className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                >
                  <option value="REPRESENTATIVE">REPRESENTATIVE</option>
                  <option value="ORGANIZING_TEAM">ORGANIZING_TEAM</option>
                  <option value="VOLUNTEER">VOLUNTEER</option>
                </select>
              </div>
              <div>
                <label htmlFor="mem-title" className="text-sm font-medium text-slate-900">
                  Role title (optional)
                </label>
                <input
                  id="mem-title"
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="Lead Logistics"
                  className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Save club assignment
            </button>
          </form>
        </section>
      </div>

      <section
        aria-labelledby="add-resp-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="add-resp-heading" className="text-lg font-semibold text-slate-900">
          Assign Member Responsibility
        </h2>
        <form onSubmit={handleAddResponsibility} className="mt-4 grid gap-4 md:grid-cols-4">
          <div>
            <label htmlFor="resp-mem" className="text-sm font-medium text-slate-900">
              Club membership
            </label>
            <select
              id="resp-mem"
              required
              value={respMembershipId}
              onChange={(e) => setRespMembershipId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="">Select member...</option>
              {memberships.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.name} — {m.club.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="resp-code" className="text-sm font-medium text-slate-900">
              Code (lowercase key)
            </label>
            <input
              id="resp-code"
              required
              value={respCode}
              onChange={(e) => setRespCode(e.target.value)}
              placeholder="checkin.desk"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="resp-label" className="text-sm font-medium text-slate-900">
              Display label
            </label>
            <input
              id="resp-label"
              required
              value={respLabel}
              onChange={(e) => setRespLabel(e.target.value)}
              placeholder="Registration Desk Lead"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Grant responsibility
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Clubs (${clubs.length})`}
        rows={clubs}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "name",
            header: "Club",
            render: (row) => (
              <div>
                <p className="font-medium text-slate-900">
                  {row.name} (/{row.slug})
                </p>
                {row.isOrganizingClub && (
                  <span className="mt-1 inline-block rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                    Organizing Club
                  </span>
                )}
              </div>
            ),
          },
          {
            key: "counts",
            header: "Members / Events",
            render: (row) => `${row._count.memberships} members / ${row._count.events} events`,
          },
          {
            key: "status",
            header: "State",
            render: (row) => (row.isActive ? "Active" : "Inactive"),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                {!(row.isOrganizingClub && row.isActive) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleClubActive(row)}
                    className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    {row.isActive ? "Deactivate" : "Activate"}
                  </button>
                )}
                {!row.isOrganizingClub && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setOrganizingClub(row)}
                    className="min-h-11 rounded border border-emerald-400 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
                  >
                    Set Organizing
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <ResponsiveTable
        caption={`Club Roster & Responsibilities (${memberships.length})`}
        rows={memberships}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "member",
            header: "Member",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.user.name}</p>
                <p className="text-xs text-slate-600">{row.user.email}</p>
              </div>
            ),
          },
          {
            key: "club",
            header: "Club & Tier",
            render: (row) => (
              <div>
                <p className="font-medium text-slate-900">{row.club.name}</p>
                <p className="text-xs text-slate-600">
                  {row.memberType} {row.title ? `— ${row.title}` : ""}
                </p>
              </div>
            ),
          },
          {
            key: "resps",
            header: "Responsibilities",
            render: (row) => (
              <div className="flex flex-wrap gap-1.5">
                {row.responsibilities.length === 0 ? (
                  <span className="text-xs text-slate-500">None</span>
                ) : (
                  row.responsibilities.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setRemoveRespTarget({
                          id: r.id,
                          label: r.label,
                          memberName: row.user.name,
                        })
                      }
                      aria-label={`Remove responsibility ${r.label} from ${row.user.name}`}
                      title={`Remove ${r.label}`}
                      className="min-h-11 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 hover:bg-red-50 hover:text-red-900"
                    >
                      {r.label} ×
                    </button>
                  ))
                )}
              </div>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <button
                type="button"
                disabled={busy}
                onClick={() => setRemoveTarget(row)}
                className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
              >
                Remove
              </button>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove club membership?"
        description={`Remove ${removeTarget?.user.name ?? ""} from ${removeTarget?.club.name ?? ""}?`}
        confirmLabel="Remove membership"
        destructive={true}
        busy={busy}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={confirmRemoveMembership}
      />

      <ConfirmDialog
        open={Boolean(removeRespTarget)}
        title="Remove member responsibility?"
        description={`Remove responsibility "${removeRespTarget?.label ?? ""}" from ${removeRespTarget?.memberName ?? ""}?`}
        confirmLabel="Remove responsibility"
        destructive={true}
        busy={busy}
        onCancel={() => setRemoveRespTarget(null)}
        onConfirm={confirmDeleteResponsibility}
      />
    </div>
  );
}
