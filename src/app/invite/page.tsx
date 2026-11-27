import type { Metadata } from "next";
import Link from "next/link";
import { InviteAcceptForm } from "@/components/auth/InviteAcceptForm";
import { inspectInvitationToken } from "@/server/services/invitation.service";

export const metadata: Metadata = {
  title: "Accept Invitation",
};

export const dynamic = "force-dynamic";

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = params.token?.trim() ?? "";

  if (!token) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold text-slate-900">
          Invitation required
        </h1>
        <p className="text-sm text-slate-700">
          Account onboarding requires a valid administrator-issued invitation
          link.
        </p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
        >
          Back to Sign in
        </Link>
      </div>
    );
  }

  let invitation: Awaited<ReturnType<typeof inspectInvitationToken>> | null =
    null;
  let errorText: string | null = null;

  try {
    invitation = await inspectInvitationToken(token);
  } catch (err) {
    errorText =
      err instanceof Error ? err.message : "This invitation cannot be used.";
  }

  if (!invitation || errorText) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-md space-y-4 rounded-lg border border-red-300 bg-red-50 p-6 text-red-950"
      >
        <h1 className="text-xl font-bold">Invitation unavailable</h1>
        <p className="text-sm">{errorText}</p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
        >
          Return to Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 id="invite-heading" className="text-2xl font-bold text-slate-900">
        Complete account setup
      </h1>
      <InviteAcceptForm
        token={token}
        email={invitation.email}
        roleKey={invitation.roleKey}
        initialName={invitation.inviteeName}
        initialStudentId={invitation.studentIdentifier}
        initialDepartment={invitation.department}
      />
    </div>
  );
}
