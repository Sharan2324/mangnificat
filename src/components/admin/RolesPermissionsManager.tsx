"use client";

import { useState } from "react";
import { ResponsiveTable, StatusBanner, apiFetch } from "./admin-ui";

export interface RoleDefinitionRow {
  id: string;
  key: "ADMIN" | "CLUB_MEMBER" | "STUDENT";
  name: string;
  description: string | null;
  userCount: number;
  permissions: string[];
}

export interface PermissionCatalogRow {
  id: string;
  key: string;
  module: string;
  description: string | null;
}

export interface RbacUserRow {
  id: string;
  email: string;
  name: string;
  status: string;
  roles: Array<"ADMIN" | "CLUB_MEMBER" | "STUDENT">;
  overrides: Array<{ key: string; granted: boolean }>;
}

export function RolesPermissionsManager({
  initialRoles,
  permissions,
  initialUsers,
}: {
  initialRoles: RoleDefinitionRow[];
  permissions: PermissionCatalogRow[];
  initialUsers: RbacUserRow[];
}) {
  const [roles, setRoles] = useState(initialRoles);
  const [users, setUsers] = useState(initialUsers);
  const [selectedUserId, setSelectedUserId] = useState(
    initialUsers[0]?.id ?? ""
  );
  const [overridePermKey, setOverridePermKey] = useState(
    permissions[0]?.key ?? ""
  );
  const [overrideAction, setOverrideAction] = useState<
    "GRANT" | "DENY" | "RESET"
  >("GRANT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const selectedUser = users.find((u) => u.id === selectedUserId) ?? null;

  async function reload() {
    const data = await apiFetch<{
      roles: RoleDefinitionRow[];
      users: RbacUserRow[];
    }>("/api/admin/roles");
    setRoles(data.roles);
    setUsers(data.users);
  }

  async function toggleUserRole(
    user: RbacUserRow,
    roleKey: "ADMIN" | "CLUB_MEMBER" | "STUDENT"
  ) {
    const has = user.roles.includes(roleKey);
    const nextRoles = has
      ? user.roles.filter((r) => r !== roleKey)
      : [...user.roles, roleKey];

    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/users/${user.id}/roles`, {
        method: "PATCH",
        body: JSON.stringify({ roleKeys: nextRoles }),
      });
      await reload();
      setSuccess(`Updated roles for ${user.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update roles");
    } finally {
      setBusy(false);
    }
  }

  async function applyOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUserId || !overridePermKey) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/users/${selectedUserId}/permissions`, {
        method: "PUT",
        body: JSON.stringify({
          permissionKey: overridePermKey,
          action: overrideAction,
        }),
      });
      await reload();
      setSuccess(
        `Applied ${overrideAction} override for "${overridePermKey}".`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update permission override"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Roles & Permissions Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Inspect system role permission bundles, manage user role memberships, and assign explicit per-user permission overrides.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <ResponsiveTable
        caption="System Roles"
        rows={roles}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "role",
            header: "Role",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">
                  {row.name} ({row.key})
                </p>
                {row.description && (
                  <p className="text-xs text-slate-600">{row.description}</p>
                )}
              </div>
            ),
          },
          {
            key: "users",
            header: "Assigned Users",
            render: (row) => row.userCount,
          },
          {
            key: "perms",
            header: "Default Permissions",
            render: (row) => (
              <p className="text-xs text-slate-700">
                {row.permissions.length} permissions ({row.permissions.slice(0, 5).join(", ")}
                {row.permissions.length > 5 ? "..." : ""})
              </p>
            ),
          },
        ]}
      />

      <section
        aria-labelledby="override-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="override-heading" className="text-lg font-semibold text-slate-900">
          Per-User Permission Override
        </h2>
        <form onSubmit={applyOverride} className="mt-4 grid gap-4 md:grid-cols-4">
          <div>
            <label htmlFor="rbac-user" className="text-sm font-medium text-slate-900">
              Target user
            </label>
            <select
              id="rbac-user"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rbac-perm" className="text-sm font-medium text-slate-900">
              Permission key
            </label>
            <select
              id="rbac-perm"
              value={overridePermKey}
              onChange={(e) => setOverridePermKey(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              {permissions.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.key} ({p.module})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rbac-action" className="text-sm font-medium text-slate-900">
              Override action
            </label>
            <select
              id="rbac-action"
              value={overrideAction}
              onChange={(e) =>
                setOverrideAction(e.target.value as "GRANT" | "DENY" | "RESET")
              }
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="GRANT">GRANT (explicitly allow)</option>
              <option value="DENY">DENY (explicitly block)</option>
              <option value="RESET">RESET (inherit role default)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              Apply override
            </button>
          </div>
        </form>

        {selectedUser && selectedUser.overrides.length > 0 && (
          <div className="mt-4 text-xs text-slate-700">
            Active overrides for <strong>{selectedUser.email}</strong>:{" "}
            {selectedUser.overrides
              .map((o) => `${o.key} (${o.granted ? "ALLOW" : "DENY"})`)
              .join(", ")}
          </div>
        )}
      </section>

      <ResponsiveTable
        caption={`User Role & Override Matrix (${users.length})`}
        rows={users}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "user",
            header: "User",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.name}</p>
                <p className="text-xs text-slate-600">{row.email}</p>
              </div>
            ),
          },
          {
            key: "roles",
            header: "Roles (toggle)",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                {(["ADMIN", "CLUB_MEMBER", "STUDENT"] as const).map((rk) => {
                  const active = row.roles.includes(rk);
                  return (
                    <button
                      key={rk}
                      type="button"
                      disabled={busy}
                      aria-pressed={active}
                      onClick={() => toggleUserRole(row, rk)}
                      className={`min-h-11 rounded px-3 py-1 text-xs font-semibold ${
                        active
                          ? "bg-slate-900 text-white"
                          : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      {rk}
                    </button>
                  );
                })}
              </div>
            ),
          },
          {
            key: "overrides",
            header: "Overrides",
            render: (row) =>
              row.overrides.length === 0 ? (
                <span className="text-xs text-slate-500">Default role only</span>
              ) : (
                <span className="text-xs text-slate-800">
                  {row.overrides
                    .map((o) => `${o.key}:${o.granted ? "+" : "-"}`)
                    .join(", ")}
                </span>
              ),
          },
        ]}
      />
    </div>
  );
}
