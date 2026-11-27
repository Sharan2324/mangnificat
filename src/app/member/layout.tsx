import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberShell } from "@/components/member/MemberShell";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { getOrganizingClubMembership } from "@/lib/permissions/policy";

export const metadata: Metadata = {
  title: "Club Member Portal",
};

export const dynamic = "force-dynamic";

export default async function MemberLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/member");
  }

  const membership = getOrganizingClubMembership(auth.user);
  if (!membership) {
    return (
      <section
        role="alert"
        className="rounded-lg border border-red-300 bg-red-50 p-6 text-red-950"
      >
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm">
          Active membership in the designated organizing club is required to
          access the Club Member Portal.
        </p>
      </section>
    );
  }

  return (
    <MemberShell
      userName={auth.user.name}
      userEmail={auth.user.email}
      clubName={membership.clubName ?? "Magnificate Organizing Club"}
      memberType={membership.memberType}
      memberTitle={membership.title}
    >
      {children}
    </MemberShell>
  );
}
