import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Account",
};

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/account");
  }

  const { user } = auth;

  return (
    <div className="account-session space-y-6">
      <section className="winter-glass-panel rounded-2xl p-6 sm:p-8">
        <p className="portal-eyebrow">Magnificat · Secure profile</p>
        <h1 className="portal-title">
          {user.roles.includes("ADMIN") ? "Administrator Account" : "Account Session"}
        </h1>
        <p className="portal-subtitle">Your identity and access for the Christmas celebration.</p>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="portal-field-label">Name</dt>
            <dd className="portal-field-value">{user.name}</dd>
          </div>
          <div>
            <dt className="portal-field-label">Email</dt>
            <dd className="portal-field-value break-all">{user.email}</dd>
          </div>
          <div>
            <dt className="portal-field-label">Roles</dt>
            <dd className="portal-field-value">{user.roles.join(", ")}</dd>
          </div>
          <div>
            <dt className="portal-field-label">Account Status</dt>
            <dd className="mt-1 inline-flex rounded-full border border-emerald-700/25 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-900">{user.status}</dd>
          </div>
        </dl>
      </section>

      <section className="winter-glass-panel rounded-2xl p-6 sm:p-8">
        <h2 className="portal-section-title">
          Effective Permissions ({user.permissions.size})
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {Array.from(user.permissions)
            .sort()
            .map((perm) => (
              <li
                key={perm}
                className="permission-chip rounded-full px-3 py-1.5 font-mono text-xs"
              >
                {perm}
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}
