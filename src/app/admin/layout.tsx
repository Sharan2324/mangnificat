import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { hasRole } from "@/lib/permissions/policy";

export const metadata: Metadata = {
  title: "Admin Portal",
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/admin");
  }

  if (!hasRole(auth.user, "ADMIN")) {
    return (
      <section
        role="alert"
        className="rounded-lg border border-red-300 bg-red-50 p-6 text-red-950"
      >
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm">
          Administrator privileges are required to access the Admin Portal.
        </p>
      </section>
    );
  }

  return (
    <AdminShell userName={auth.user.name} userEmail={auth.user.email}>
      {children}
    </AdminShell>
  );
}
