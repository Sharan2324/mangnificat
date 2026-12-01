"use client";

import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";

interface CreatedInviteSummary {
  id: string;
  email: string;
  roleKey: string;
  status: string;
  expiresAt: string;
  emailStatus?: string | null;
  emailLastError?: string | null;
  devAcceptPath?: string;
}

export function AdminInvitePanel({
  onInvited,
}: {
  onInvited?: () => void | Promise<void>;
} = {}) {
  const hydrated = useHydrated();
  const [email, setEmail] = useState("");
  const [inviteeName, setInviteeName] = useState("");
  const [roleKey, setRoleKey] = useState<"STUDENT" | "CLUB_MEMBER">("STUDENT");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] =
    useState<CreatedInviteSummary | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setCreatedInvite(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "fetch",
        },
        body: JSON.stringify({
          email,
          ...(inviteeName.trim() ? { inviteeName: inviteeName.trim() } : {}),
          roleKey,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMessage(
          json?.error?.message ?? "Failed to create invitation."
        );
        return;
      }

      setCreatedInvite({
        ...json.data.invitation,
        ...(json.data.emailDelivery
          ? {
              emailStatus: json.data.emailDelivery.status,
              emailLastError: json.data.emailDelivery.errorMessage,
            }
          : {}),
        ...(typeof json.data.devAcceptPath === "string"
          ? { devAcceptPath: json.data.devAcceptPath }
          : {}),
      });
      setEmail("");
      setInviteeName("");
      if (onInvited) {
        await Promise.resolve(onInvited()).catch(() => undefined);
      }
    } catch {
      setErrorMessage("Network error while creating invitation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="admin-invite-heading" className="space-y-4">
      <h2 id="admin-invite-heading" className="portal-section-title">
        Create Controlled Invitation
      </h2>

      <form
        onSubmit={handleSubmit}
        className="admin-invite-form winter-glass-panel space-y-4 rounded-2xl p-5 sm:p-6"
      >
        <div
          role="alert"
          aria-live="assertive"
          className={
            errorMessage
              ? "rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
              : "visually-hidden"
          }
        >
          {errorMessage ?? ""}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-invite-email"
            className="text-sm font-semibold text-[#4b2330]"
          >
            Invitee email
          </label>
          <input
            id="admin-invite-email"
            name="email"
            type="email"
            required
            disabled={!hydrated || submitting}
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="form-control w-full rounded-xl border border-[#d5bd91] bg-white/80 px-3 py-2 text-[#35121f]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-invite-name"
            className="text-sm font-semibold text-[#4b2330]"
          >
            Invitee name (optional)
          </label>
          <input
            id="admin-invite-name"
            name="inviteeName"
            type="text"
            disabled={!hydrated || submitting}
            value={inviteeName}
            onChange={(e) => setInviteeName(e.target.value)}
            className="form-control w-full rounded-xl border border-[#d5bd91] bg-white/80 px-3 py-2 text-[#35121f]"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-[#4b2330]">
            Assigned role
          </legend>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[#4b2330]">
              <input
                type="radio"
                name="roleKey"
                value="STUDENT"
                disabled={!hydrated || submitting}
                checked={roleKey === "STUDENT"}
                className="accent-[#762541]"
                onChange={() => setRoleKey("STUDENT")}
              />
              Student
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[#4b2330]">
              <input
                type="radio"
                name="roleKey"
                value="CLUB_MEMBER"
                disabled={!hydrated || submitting}
                checked={roleKey === "CLUB_MEMBER"}
                className="accent-[#762541]"
                onChange={() => setRoleKey("CLUB_MEMBER")}
              />
              Club Member
            </label>
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={!hydrated || submitting}
          className="portal-action min-h-12 rounded-xl px-5 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {submitting ? "Issuing invitation..." : "Issue invitation"}
        </button>

        {createdInvite && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950"
          >
            Invitation issued for <strong>{createdInvite.email}</strong> (
            {createdInvite.roleKey}) — status: {createdInvite.status}.
            {createdInvite.emailStatus === "ACCEPTED_BY_PROVIDER" && (
              <span className="ml-1 font-medium">
                Email accepted by Resend for delivery.
              </span>
            )}
            {createdInvite.emailStatus === "FAILED" && (
              <p className="mt-1 text-xs font-medium text-amber-900">
                Invitation saved, but Resend email failed:{" "}
                {createdInvite.emailLastError ?? "Delivery error"}. You can retry from the invitations table.
              </p>
            )}
            {createdInvite.devAcceptPath && (
              <p className="mt-2 break-all text-xs">
                <strong>Local dev acceptance link:</strong>{" "}
                <Link
                  href={createdInvite.devAcceptPath}
                  className="font-mono underline hover:text-emerald-800"
                >
                  {createdInvite.devAcceptPath}
                </Link>
              </p>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
