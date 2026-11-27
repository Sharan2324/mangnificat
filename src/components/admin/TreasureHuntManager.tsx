"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface HuntSummaryRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  participationMode: "INDIVIDUAL" | "TEAM" | "BOTH";
  isActive: boolean;
  maxTeamSize: number;
  _count: { clues: number; participants: number; teams: number };
}

interface HuntDetail {
  id: string;
  title: string;
  participationMode: "INDIVIDUAL" | "TEAM" | "BOTH";
  isActive: boolean;
  clues: Array<{
    id: string;
    orderIndex: number;
    title: string;
    prompt: string;
    hint: string | null;
    clueType: "TEXT_CODE" | "QR_TOKEN" | "MANUAL_MARSHAL";
    points: number;
    isActive: boolean;
  }>;
  teams: Array<{
    id: string;
    name: string;
    captain: { name: string };
    _count: { participants: number };
  }>;
  participants: Array<{
    id: string;
    score: number;
    user: { id: string; name: string; email: string };
    team: { id: string; name: string } | null;
  }>;
}

export function TreasureHuntManager({
  initialHunts,
}: {
  initialHunts: HuntSummaryRow[];
}) {
  const hydrated = useHydrated();
  const [hunts, setHunts] = useState(initialHunts);
  const [detail, setDetail] = useState<HuntDetail | null>(null);
  const [editingHuntId, setEditingHuntId] = useState<string | null>(null);
  const [editingClueId, setEditingClueId] = useState<string | null>(null);
  const [deleteClueTarget, setDeleteClueTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<"INDIVIDUAL" | "TEAM" | "BOTH">("BOTH");
  const [maxTeamSize, setMaxTeamSize] = useState("4");

  const [clueOrder, setClueOrder] = useState("1");
  const [clueTitle, setClueTitle] = useState("");
  const [cluePrompt, setCluePrompt] = useState("");
  const [clueHint, setClueHint] = useState("");
  const [clueType, setClueType] =
    useState<"TEXT_CODE" | "QR_TOKEN" | "MANUAL_MARSHAL">("TEXT_CODE");
  const [clueAnswer, setClueAnswer] = useState("");
  const [cluePoints, setCluePoints] = useState("20");

  const [verifyClueId, setVerifyClueId] = useState("");
  const [verifyParticipantId, setVerifyParticipantId] = useState("");

  async function reloadHunts() {
    const data = await apiFetch<{ hunts: HuntSummaryRow[] }>(
      "/api/admin/treasure-hunt"
    );
    setHunts(data.hunts);
  }

  async function loadDetail(huntId: string) {
    setBusy(true);
    setError(null);
    setEditingClueId(null);
    try {
      const data = await apiFetch<{ hunt: HuntDetail }>(
        `/api/admin/treasure-hunt/${huntId}`
      );
      setDetail(data.hunt);
      setClueOrder(String((data.hunt.clues.at(-1)?.orderIndex ?? 0) + 1));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Treasure Hunt"
      );
    } finally {
      setBusy(false);
    }
  }

  function resetHuntForm() {
    setEditingHuntId(null);
    setSlug("");
    setTitle("");
    setDescription("");
    setMode("BOTH");
    setMaxTeamSize("4");
  }

  function startEditHunt(hunt: HuntSummaryRow) {
    setEditingHuntId(hunt.id);
    setSlug(hunt.slug);
    setTitle(hunt.title);
    setDescription(hunt.description);
    setMode(hunt.participationMode);
    setMaxTeamSize(String(hunt.maxTeamSize));
    setError(null);
    setSuccess(null);
  }

  function resetClueForm() {
    setEditingClueId(null);
    setClueTitle("");
    setCluePrompt("");
    setClueHint("");
    setClueType("TEXT_CODE");
    setClueAnswer("");
    setCluePoints("20");
    if (detail) {
      setClueOrder(String((detail.clues.at(-1)?.orderIndex ?? 0) + 1));
    }
  }

  function startEditClue(clue: HuntDetail["clues"][number]) {
    setEditingClueId(clue.id);
    setClueOrder(String(clue.orderIndex));
    setClueTitle(clue.title);
    setCluePrompt(clue.prompt);
    setClueHint(clue.hint ?? "");
    setClueType(clue.clueType);
    setClueAnswer("");
    setCluePoints(String(clue.points));
    setError(null);
    setSuccess(null);
  }

  async function handleCreateHunt(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (editingHuntId) {
        const updated = await apiFetch<{ hunt: { id: string; title: string } }>(
          `/api/admin/treasure-hunt/${editingHuntId}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              title,
              description,
              participationMode: mode,
              maxTeamSize: Number(maxTeamSize),
            }),
          }
        );
        resetHuntForm();
        await reloadHunts();
        if (detail?.id === updated.hunt.id) {
          await loadDetail(updated.hunt.id);
        }
        setSuccess(`Updated Treasure Hunt "${updated.hunt.title}".`);
      } else {
        const created = await apiFetch<{ hunt: { id: string; title: string } }>(
          "/api/admin/treasure-hunt",
          {
            method: "POST",
            body: JSON.stringify({
              slug,
              title,
              description,
              participationMode: mode,
              maxTeamSize: Number(maxTeamSize),
              isActive: false,
            }),
          }
        );
        resetHuntForm();
        await reloadHunts();
        await loadDetail(created.hunt.id);
        setSuccess(`Created Treasure Hunt "${created.hunt.title}".`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function toggleHuntActive(hunt: HuntSummaryRow) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/treasure-hunt/${hunt.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !hunt.isActive }),
      });
      await reloadHunts();
      if (detail?.id === hunt.id) {
        await loadDetail(hunt.id);
      }
      setSuccess(
        `Hunt "${hunt.title}" is now ${!hunt.isActive ? "ACTIVE" : "INACTIVE"}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update hunt");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateClue(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (editingClueId) {
        await apiFetch(`/api/admin/treasure-hunt/${detail.id}/clues`, {
          method: "PATCH",
          body: JSON.stringify({
            clueId: editingClueId,
            orderIndex: Number(clueOrder),
            title: clueTitle,
            prompt: cluePrompt,
            hint: clueHint.trim() || null,
            clueType,
            ...(clueAnswer.trim() ? { answer: clueAnswer.trim() } : {}),
            points: Number(cluePoints),
          }),
        });
        setEditingClueId(null);
        setClueTitle("");
        setCluePrompt("");
        setClueHint("");
        setClueAnswer("");
        await reloadHunts();
        await loadDetail(detail.id);
        setSuccess("Updated Treasure Hunt clue.");
      } else {
        await apiFetch(`/api/admin/treasure-hunt/${detail.id}/clues`, {
          method: "POST",
          body: JSON.stringify({
            orderIndex: Number(clueOrder),
            title: clueTitle,
            prompt: cluePrompt,
            hint: clueHint.trim() || null,
            clueType,
            answer: clueAnswer,
            points: Number(cluePoints),
            isActive: true,
          }),
        });
        setClueTitle("");
        setCluePrompt("");
        setClueHint("");
        setClueAnswer("");
        await reloadHunts();
        await loadDetail(detail.id);
        setSuccess("Clue added and answer hashed securely.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save clue");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteClue() {
    if (!detail || !deleteClueTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/treasure-hunt/${detail.id}/clues`, {
        method: "DELETE",
        body: JSON.stringify({ clueId: deleteClueTarget.id }),
      });
      setDeleteClueTarget(null);
      await reloadHunts();
      await loadDetail(detail.id);
      setSuccess("Deleted clue.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleMarshalVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !verifyClueId || !verifyParticipantId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ pointsAwarded: number }>(
        `/api/admin/treasure-hunt/${detail.id}/verify`,
        {
          method: "POST",
          body: JSON.stringify({
            clueId: verifyClueId,
            participantId: verifyParticipantId,
            isCorrect: true,
          }),
        }
      );
      await loadDetail(detail.id);
      setSuccess(`Verified checkpoint; awarded ${res.pointsAwarded} points.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Treasure Hunt Administration
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Configure individual/team hunts, author clues (answers are stored exclusively as salted HMAC hashes and never returned in API responses), and perform marshal verification.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="th-create-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="th-create-heading" className="text-lg font-semibold text-slate-900">
            {editingHuntId ? "Edit Treasure Hunt" : "Create Treasure Hunt"}
          </h2>
          {editingHuntId && (
            <button
              type="button"
              onClick={resetHuntForm}
              className="min-h-11 rounded border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
            >
              Cancel edit
            </button>
          )}
        </div>
        <form onSubmit={handleCreateHunt} className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="th-title" className="text-sm font-medium text-slate-900">
              Hunt title
            </label>
            <input
              id="th-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="th-slug" className="text-sm font-medium text-slate-900">
              Slug
            </label>
            <input
              id="th-slug"
              required
              disabled={Boolean(editingHuntId)}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="starlight-campus-hunt-2026"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label htmlFor="th-mode" className="text-sm font-medium text-slate-900">
              Participation mode
            </label>
            <select
              id="th-mode"
              value={mode}
              onChange={(e) =>
                setMode(e.target.value as "INDIVIDUAL" | "TEAM" | "BOTH")
              }
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="BOTH">BOTH (Individual & Team)</option>
              <option value="INDIVIDUAL">INDIVIDUAL only</option>
              <option value="TEAM">TEAM only</option>
            </select>
          </div>
          <div>
            <label htmlFor="th-team-size" className="text-sm font-medium text-slate-900">
              Max team size
            </label>
            <input
              id="th-team-size"
              type="number"
              min={1}
              max={20}
              value={maxTeamSize}
              onChange={(e) => setMaxTeamSize(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="th-desc" className="text-sm font-medium text-slate-900">
              Rules & briefing
            </label>
            <textarea
              id="th-desc"
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {editingHuntId ? "Update hunt" : "Create hunt"}
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Treasure Hunts (${hunts.length})`}
        rows={hunts}
        rowKey={(h) => h.id}
        columns={[
          {
            key: "title",
            header: "Hunt",
            render: (h) => `${h.title} (/${h.slug})`,
          },
          {
            key: "mode",
            header: "Mode & Status",
            render: (h) => `${h.participationMode} — ${h.isActive ? "ACTIVE" : "INACTIVE"}`,
          },
          {
            key: "counts",
            header: "Clues / Players",
            render: (h) =>
              `${h._count.clues} clues / ${h._count.participants} players (${h._count.teams} teams)`,
          },
          {
            key: "actions",
            header: "Actions",
            render: (h) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => startEditHunt(h)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => loadDetail(h.id)}
                  className="min-h-11 rounded bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Clues & Scores
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleHuntActive(h)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  {h.isActive ? "Deactivate" : "Activate"}
                </button>
              </div>
            ),
          },
        ]}
      />

      {detail && (
        <section
          aria-labelledby="th-detail-heading"
          className="space-y-6 rounded-lg border border-emerald-300 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="th-detail-heading" className="text-lg font-bold text-slate-900">
              Clue Builder & Leaderboard — {detail.title}
            </h2>
            {editingClueId && (
              <button
                type="button"
                onClick={resetClueForm}
                className="min-h-11 rounded border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
              >
                Cancel clue edit
              </button>
            )}
          </div>

          <form onSubmit={handleCreateClue} className="grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="clue-order" className="text-sm font-medium text-slate-900">
                Clue step #
              </label>
              <input
                id="clue-order"
                type="number"
                min={1}
                required
                value={clueOrder}
                onChange={(e) => setClueOrder(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="clue-title" className="text-sm font-medium text-slate-900">
                Clue title
              </label>
              <input
                id="clue-title"
                required
                value={clueTitle}
                onChange={(e) => setClueTitle(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="clue-prompt" className="text-sm font-medium text-slate-900">
                Clue riddle / prompt
              </label>
              <textarea
                id="clue-prompt"
                rows={2}
                required
                value={cluePrompt}
                onChange={(e) => setCluePrompt(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="clue-type" className="text-sm font-medium text-slate-900">
                Verification type
              </label>
              <select
                id="clue-type"
                value={clueType}
                onChange={(e) =>
                  setClueType(
                    e.target.value as "TEXT_CODE" | "QR_TOKEN" | "MANUAL_MARSHAL"
                  )
                }
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
              >
                <option value="TEXT_CODE">TEXT_CODE</option>
                <option value="QR_TOKEN">QR_TOKEN</option>
                <option value="MANUAL_MARSHAL">MANUAL_MARSHAL</option>
              </select>
            </div>
            <div>
              <label htmlFor="clue-answer" className="text-sm font-medium text-slate-900">
                {editingClueId
                  ? "New secret answer (leave blank to keep existing)"
                  : "Secret answer / code (hashed on save)"}
              </label>
              <input
                id="clue-answer"
                required={!editingClueId}
                value={clueAnswer}
                onChange={(e) => setClueAnswer(e.target.value)}
                placeholder="BETHLEHEM-STAR"
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="clue-points" className="text-sm font-medium text-slate-900">
                Points
              </label>
              <input
                id="clue-points"
                type="number"
                min={0}
                value={cluePoints}
                onChange={(e) => setCluePoints(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="clue-hint" className="text-sm font-medium text-slate-900">
                Hint (optional)
              </label>
              <input
                id="clue-hint"
                value={clueHint}
                onChange={(e) => setClueHint(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={!hydrated || busy}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {editingClueId ? "Update clue" : "Add clue"}
              </button>
            </div>
          </form>

          <ResponsiveTable
            caption={`Configured Clues (${detail.clues.length})`}
            rows={detail.clues}
            rowKey={(c) => c.id}
            columns={[
              {
                key: "order",
                header: "Step",
                render: (c) => `#${c.orderIndex}`,
              },
              {
                key: "title",
                header: "Clue",
                render: (c) => (
                  <div>
                    <p className="font-semibold text-slate-900">{c.title}</p>
                    <p className="text-xs text-slate-600">{c.prompt}</p>
                  </div>
                ),
              },
              {
                key: "meta",
                header: "Type & Points",
                render: (c) => `${c.clueType} (${c.points} pts)`,
              },
              {
                key: "actions",
                header: "Actions",
                render: (c) => (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startEditClue(c)}
                      className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setDeleteClueTarget({ id: c.id, title: c.title })
                      }
                      className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                    >
                      Delete
                    </button>
                  </div>
                ),
              },
            ]}
          />

          {detail.participants.length > 0 && detail.clues.length > 0 && (
            <form
              onSubmit={handleMarshalVerify}
              className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 md:grid-cols-3"
            >
              <div>
                <label htmlFor="verify-clue" className="text-sm font-medium text-slate-900">
                  Marshal verify clue
                </label>
                <select
                  id="verify-clue"
                  required
                  value={verifyClueId}
                  onChange={(e) => setVerifyClueId(e.target.value)}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                >
                  <option value="">Select clue...</option>
                  {detail.clues.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.orderIndex} {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="verify-player" className="text-sm font-medium text-slate-900">
                  Participant
                </label>
                <select
                  id="verify-player"
                  required
                  value={verifyParticipantId}
                  onChange={(e) => setVerifyParticipantId(e.target.value)}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                >
                  <option value="">Select player...</option>
                  {detail.participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.user.name} ({p.score} pts)
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={!hydrated || busy}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
                >
                  Mark clue solved
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteClueTarget)}
        title="Delete clue?"
        description={`Remove clue "${deleteClueTarget?.title ?? ""}" from this Treasure Hunt?`}
        confirmLabel="Delete clue"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteClueTarget(null)}
        onConfirm={confirmDeleteClue}
      />
    </div>
  );
}
