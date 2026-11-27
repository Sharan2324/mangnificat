"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface SecretSantaCampaignRow {
  id: string;
  clubId: string;
  year: number;
  title: string;
  description: string | null;
  budgetRule: string | null;
  status: "DRAFT" | "SIGNUP_OPEN" | "MATCHED" | "COMPLETED";
  matchedAt: string | null;
  club: { id: string; name: string; slug: string };
  _count: { participants: number; pairs: number };
}

interface CampaignDetail {
  id: string;
  clubId: string;
  year: number;
  title: string;
  status: "DRAFT" | "SIGNUP_OPEN" | "MATCHED" | "COMPLETED";
  club: { id: string; name: string; slug: string; isActive: boolean };
  eligibleUsers: Array<{ id: string; name: string; email: string }>;
  participants: Array<{
    id: string;
    userId: string;
    wishlist: string | null;
    giftStatus: "PENDING" | "PURCHASED" | "DROPPED_OFF" | "RECEIVED";
    user: { id: string; name: string; email: string };
  }>;
}

interface PairInspectionRow {
  id: string;
  revealAllowed: boolean;
  giverParticipant: {
    id: string;
    giftStatus: "PENDING" | "PURCHASED" | "DROPPED_OFF" | "RECEIVED";
    user: { name: string; email: string };
  };
  receiverParticipant: {
    id: string;
    wishlist: string | null;
    user: { name: string; email: string };
  };
}

export function SecretSantaManager({
  initialCampaigns,
  clubs,
}: {
  initialCampaigns: SecretSantaCampaignRow[];
  clubs: Array<{ id: string; name: string; slug: string }>;
}) {
  const hydrated = useHydrated();
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [selectedDetail, setSelectedDetail] = useState<CampaignDetail | null>(
    null
  );
  const [inspectedPairs, setInspectedPairs] = useState<
    PairInspectionRow[] | null
  >(null);
  const [confirmMatchOpen, setConfirmMatchOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [clubId, setClubId] = useState(clubs[0]?.id ?? "");
  const [year, setYear] = useState("2026");
  const [title, setTitle] = useState("");
  const [budgetRule, setBudgetRule] = useState("");
  const [description, setDescription] = useState("");

  const [enrollUserId, setEnrollUserId] = useState("");
  const [enrollWishlist, setEnrollWishlist] = useState("");

  async function reloadCampaigns() {
    const data = await apiFetch<{ campaigns: SecretSantaCampaignRow[] }>(
      "/api/admin/secret-santa"
    );
    setCampaigns(data.campaigns);
  }

  async function loadCampaignDetail(campaignId: string) {
    setBusy(true);
    setError(null);
    setInspectedPairs(null);
    try {
      const data = await apiFetch<{ campaign: CampaignDetail }>(
        `/api/admin/secret-santa/${campaignId}`
      );
      setSelectedDetail(data.campaign);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load campaign details"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const created = await apiFetch<{ campaign: { id: string; title: string } }>(
        "/api/admin/secret-santa",
        {
          method: "POST",
          body: JSON.stringify({
            clubId,
            year: Number(year),
            title,
            budgetRule: budgetRule.trim() || null,
            description: description.trim() || null,
          }),
        }
      );
      setTitle("");
      setBudgetRule("");
      setDescription("");
      await reloadCampaigns();
      await loadCampaignDetail(created.campaign.id);
      setSuccess(`Created Secret Santa round "${created.campaign.title}".`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create Secret Santa round"
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(status: SecretSantaCampaignRow["status"]) {
    if (!selectedDetail) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/secret-santa/${selectedDetail.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await reloadCampaigns();
      await loadCampaignDetail(selectedDetail.id);
      setSuccess(`Updated campaign status to ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setBusy(false);
    }
  }

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDetail || !enrollUserId) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(
        `/api/admin/secret-santa/${selectedDetail.id}/participants`,
        {
          method: "POST",
          body: JSON.stringify({
            userId: enrollUserId,
            wishlist: enrollWishlist.trim() || null,
          }),
        }
      );
      setEnrollUserId("");
      setEnrollWishlist("");
      await reloadCampaigns();
      await loadCampaignDetail(selectedDetail.id);
      setSuccess("Participant enrolled in Secret Santa.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrollment failed");
    } finally {
      setBusy(false);
    }
  }

  async function removeParticipant(participantId: string) {
    if (!selectedDetail) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/api/admin/secret-santa/${selectedDetail.id}/participants`,
        {
          method: "DELETE",
          body: JSON.stringify({ participantId }),
        }
      );
      await reloadCampaigns();
      await loadCampaignDetail(selectedDetail.id);
      setSuccess("Removed participant.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Removal failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmRunMatching() {
    if (!selectedDetail) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await apiFetch<{ pairCount: number }>(
        `/api/admin/secret-santa/${selectedDetail.id}/match`,
        { method: "POST" }
      );
      setConfirmMatchOpen(false);
      await reloadCampaigns();
      await loadCampaignDetail(selectedDetail.id);
      setSuccess(
        `Generated ${result.pairCount} cyclic Secret Santa pairings with zero self-matches.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Matching failed");
      setConfirmMatchOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function inspectPairsAudited() {
    if (!selectedDetail) return;
    setBusy(true);
    setError(null);
    try {
      const data = await apiFetch<{ pairs: PairInspectionRow[] }>(
        `/api/admin/secret-santa/${selectedDetail.id}/pairs`
      );
      setInspectedPairs(data.pairs);
      setSuccess("Loaded pairings (this inspection was recorded in Audit Logs).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pairings");
    } finally {
      setBusy(false);
    }
  }

  async function updatePair(
    pairId: string,
    patch: {
      giftStatus?: "PENDING" | "PURCHASED" | "DROPPED_OFF" | "RECEIVED";
      revealAllowed?: boolean;
    }
  ) {
    if (!selectedDetail) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/secret-santa/${selectedDetail.id}/pairs`, {
        method: "PATCH",
        body: JSON.stringify({ pairId, ...patch }),
      });
      await inspectPairsAudited();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update pair");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Secret Santa Administration
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Configure Secret Santa rounds, manage participants, execute bijective matching inside database transactions, and audit pairing inspections.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="ss-create-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="ss-create-heading" className="text-lg font-semibold text-slate-900">
          Create Secret Santa Campaign
        </h2>
        <form onSubmit={handleCreateCampaign} className="mt-4 grid gap-4 md:grid-cols-4">
          <div>
            <label htmlFor="ss-club" className="text-sm font-medium text-slate-900">
              Organizing club
            </label>
            <select
              id="ss-club"
              required
              value={clubId}
              onChange={(e) => setClubId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              {clubs.length === 0 ? (
                <option value="">No active organizing club</option>
              ) : (
                clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label htmlFor="ss-year" className="text-sm font-medium text-slate-900">
              Year
            </label>
            <input
              id="ss-year"
              type="number"
              required
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="ss-title" className="text-sm font-medium text-slate-900">
              Campaign title
            </label>
            <input
              id="ss-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Magnificate Christmas 2026 Gift Exchange"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="ss-budget" className="text-sm font-medium text-slate-900">
              Budget guideline
            </label>
            <input
              id="ss-budget"
              value={budgetRule}
              onChange={(e) => setBudgetRule(e.target.value)}
              placeholder="Max ₹500"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="ss-desc" className="text-sm font-medium text-slate-900">
              Notes / rules (optional)
            </label>
            <input
              id="ss-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={!hydrated || busy || clubs.length === 0}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Create campaign
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Secret Santa Campaigns (${campaigns.length})`}
        rows={campaigns}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "club",
            header: "Club",
            render: (row) => row.club.name,
          },
          {
            key: "title",
            header: "Campaign",
            render: (row) => `${row.year} — ${row.title}`,
          },
          {
            key: "status",
            header: "Status",
            render: (row) => row.status,
          },
          {
            key: "counts",
            header: "Participants / Pairs",
            render: (row) =>
              `${row._count.participants} enrolled / ${row._count.pairs} matched`,
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <button
                type="button"
                disabled={busy}
                onClick={() => loadCampaignDetail(row.id)}
                className="min-h-11 rounded bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Manage round
              </button>
            ),
          },
        ]}
      />

      {selectedDetail && (
        <section
          aria-labelledby="ss-detail-heading"
          className="space-y-4 rounded-lg border border-emerald-300 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="ss-detail-heading" className="text-lg font-bold text-slate-900">
                Managing: {selectedDetail.club.name} · {selectedDetail.year} — {selectedDetail.title} ({selectedDetail.status})
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedDetail.status === "DRAFT" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateStatus("SIGNUP_OPEN")}
                  className="min-h-11 rounded border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Open signups
                </button>
              )}
              {(selectedDetail.status === "DRAFT" ||
                selectedDetail.status === "SIGNUP_OPEN") && (
                <button
                  type="button"
                  disabled={busy || selectedDetail.participants.length < 2}
                  onClick={() => setConfirmMatchOpen(true)}
                  className="min-h-11 rounded bg-emerald-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  Run matching ({selectedDetail.participants.length} enrolled)
                </button>
              )}
              {selectedDetail.status === "MATCHED" && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={inspectPairsAudited}
                    className="min-h-11 rounded border border-slate-400 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Inspect pairings (audited)
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus("COMPLETED")}
                    className="min-h-11 rounded border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    Mark completed
                  </button>
                </>
              )}
            </div>
          </div>

          {selectedDetail.status !== "MATCHED" &&
            selectedDetail.status !== "COMPLETED" && (
              <form onSubmit={handleEnroll} className="grid gap-3 md:grid-cols-3">
                <div>
                  <label htmlFor="ss-enroll-user" className="text-sm font-medium text-slate-900">
                    Enroll participant
                  </label>
                  <select
                    id="ss-enroll-user"
                    required
                    value={enrollUserId}
                    onChange={(e) => setEnrollUserId(e.target.value)}
                    className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                  >
                    <option value="">
                      {selectedDetail.eligibleUsers.length === 0
                        ? "No active members in this club yet"
                        : "Select active club member..."}
                    </option>
                    {selectedDetail.eligibleUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ss-wishlist" className="text-sm font-medium text-slate-900">
                    Wishlist (optional)
                  </label>
                  <input
                    id="ss-wishlist"
                    value={enrollWishlist}
                    onChange={(e) => setEnrollWishlist(e.target.value)}
                    className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={!hydrated || busy}
                    className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Add participant
                  </button>
                </div>
              </form>
            )}

          <ResponsiveTable
            caption={`Enrolled Participants (${selectedDetail.participants.length})`}
            rows={selectedDetail.participants}
            rowKey={(p) => p.id}
            columns={[
              {
                key: "user",
                header: "Participant",
                render: (p) => `${p.user.name} (${p.user.email})`,
              },
              {
                key: "wishlist",
                header: "Wishlist",
                render: (p) => p.wishlist ?? "—",
              },
              {
                key: "gift",
                header: "Gift Status",
                render: (p) => p.giftStatus,
              },
              {
                key: "actions",
                header: "Actions",
                render: (p) =>
                  selectedDetail.status === "DRAFT" ||
                  selectedDetail.status === "SIGNUP_OPEN" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeParticipant(p.id)}
                      className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                    >
                      Remove
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">Locked</span>
                  ),
              },
            ]}
          />

          {inspectedPairs && (
            <ResponsiveTable
              caption="Matched Pairings (Audit-Logged View)"
              rows={inspectedPairs}
              rowKey={(pair) => pair.id}
              columns={[
                {
                  key: "giver",
                  header: "Giver (Secret Santa)",
                  render: (pair) =>
                    `${pair.giverParticipant.user.name} (${pair.giverParticipant.user.email})`,
                },
                {
                  key: "receiver",
                  header: "Recipient",
                  render: (pair) =>
                    `${pair.receiverParticipant.user.name} (${pair.receiverParticipant.user.email})`,
                },
                {
                  key: "status",
                  header: "Gift & Reveal",
                  render: (pair) => (
                    <span>
                      {pair.giverParticipant.giftStatus} / Reveal:{" "}
                      {pair.revealAllowed ? "Yes" : "Hidden"}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Controls",
                  render: (pair) => (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          updatePair(pair.id, {
                            revealAllowed: !pair.revealAllowed,
                          })
                        }
                        className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        {pair.revealAllowed ? "Hide reveal" : "Allow reveal"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          updatePair(pair.id, { giftStatus: "DROPPED_OFF" })
                        }
                        className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        Mark dropped off
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmMatchOpen}
        title="Run Secret Santa matching?"
        description="This generates a randomized cyclic pairing across all enrolled organizing-club participants inside a locked database transaction. Pairings are final once matched."
        confirmLabel="Run matching now"
        busy={busy}
        onCancel={() => setConfirmMatchOpen(false)}
        onConfirm={confirmRunMatching}
      />
    </div>
  );
}
