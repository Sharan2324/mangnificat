"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";

const ADMIN_NAV_GROUPS = [
  {
    group: "Overview",
    items: [{ href: "/admin", label: "Dashboard" }],
  },
  {
    group: "Festival Operations",
    items: [
      { href: "/admin/events", label: "Events" },
      { href: "/admin/schedule", label: "Daily Schedule" },
      { href: "/admin/registrations", label: "Registrations" },
      { href: "/admin/participation", label: "Participation" },
    ],
  },
  {
    group: "People & Access",
    items: [
      { href: "/admin/students", label: "Students & Invites" },
      { href: "/admin/club-members", label: "Clubs & Members" },
      { href: "/admin/roles", label: "Roles & Permissions" },
    ],
  },
  {
    group: "Special Activities",
    items: [
      { href: "/admin/secret-santa", label: "Secret Santa" },
      { href: "/admin/treasure-hunt", label: "Treasure Hunt" },
    ],
  },
  {
    group: "Moderation & Content",
    items: [
      { href: "/admin/letters", label: "Unsent Letters" },
      { href: "/admin/tree-wishes", label: "Christmas Tree Wishes" },
      { href: "/admin/gallery", label: "Gallery" },
      { href: "/admin/memories", label: "Memories" },
      { href: "/admin/content", label: "Public Content" },
    ],
  },
  {
    group: "Governance",
    items: [
      { href: "/admin/settings", label: "Platform Settings" },
      { href: "/admin/audit-logs", label: "Audit Logs" },
    ],
  },
] as const;

function AdminNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="space-y-5">
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.group} className="space-y-1">
          <p className="px-3 text-xs font-bold uppercase tracking-wider text-[#8b6426]">
            {group.group}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                    className={`flex min-h-11 items-center rounded-md border-l-4 px-3 py-2 text-sm ${
                      active
                        ? "border-[#6b1834] bg-[#54182f] font-semibold text-[#fff9ee]"
                        : "border-transparent font-medium text-[#573842] hover:border-[#c49b53] hover:bg-[#f5e8cf] hover:text-[#35121f]"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function AdminShell({
  userName,
  userEmail,
  children,
}: {
  userName: string;
  userEmail: string;
  children: React.ReactNode;
}) {
  const drawerId = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  return (
    <div className="space-y-4">
      <div className="winter-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            aria-label="Open admin navigation menu"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <div>
            <p className="portal-eyebrow text-xs">
              Magnificat 2026 Admin Portal
            </p>
            <p className="text-sm text-[#684b52]">
              Signed in as <strong className="text-[#35121f]">{userName}</strong> ({userEmail})
            </p>
          </div>
        </div>
      </div>

      <dialog
        ref={drawerRef}
        id={drawerId}
        aria-label="Admin navigation drawer"
        onClose={() => {
          if (drawerRef.current) drawerRef.current.returnValue = "";
          setDrawerOpen(false);
        }}
        className="portal-drawer fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-80 max-w-[85vw] overflow-y-auto p-4 text-slate-900 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#d7c398] pb-3">
          <span className="text-sm font-bold text-[#481b2b]">
            Admin Navigation
          </span>
          <button
            type="button"
            autoFocus
            aria-label="Close admin navigation menu"
            onClick={() => setDrawerOpen(false)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[#d7c398] bg-[#fffaf0] text-[#481b2b] hover:bg-[#f5e8cf]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Mobile admin navigation">
          <AdminNavLinks onNavigate={() => setDrawerOpen(false)} />
        </nav>
      </dialog>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
        <aside className="winter-glass-panel hidden rounded-2xl p-4 shadow-sm lg:block">
          <nav aria-label="Admin navigation">
            <AdminNavLinks />
          </nav>
        </aside>

        <div className="min-w-0 space-y-6">{children}</div>
      </div>
    </div>
  );
}
