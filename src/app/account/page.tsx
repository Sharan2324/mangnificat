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
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Account Session</h1>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-medium text-slate-600">Name</dt>
            <dd className="text-slate-900">{user.name}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Email</dt>
            <dd className="text-slate-900">{user.email}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Roles</dt>
            <dd className="text-slate-900">{user.roles.join(", ")}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Account Status</dt>
            <dd className="text-slate-900">{user.status}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Effective Permissions ({user.permissions.size})
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {Array.from(user.permissions)
            .sort()
            .map((perm) => (
              <li
                key={perm}
                className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-800"
              >
                {perm}
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}
