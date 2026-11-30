"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { useHydrated } from "@/lib/hooks/use-hydrated";

const MEMBER_NAV_GROUPS = [
  {
    group: "Overview",
    items: [{ href: "/member", label: "Dashboard" }],
  },
  {
    group: "Operations",
    items: [
      { href: "/member/tasks", label: "Assigned Tasks" },
      { href: "/member/events", label: "Assigned Events" },
      { href: "/member/check-in", label: "Registration Check-in" },
      { href: "/member/participation", label: "Participation" },
    ],
  },
  {
    group: "Club Community",
    items: [
      { href: "/community", label: "Community Board" },
      { href: "/tree-wishes", label: "Christmas Tree Wishes" },
      { href: "/gallery", label: "Photo Gallery" },
      { href: "/member/submissions", label: "Gallery & Memories" },
      { href: "/member/announcements", label: "Announcements" },
      { href: "/member/activity", label: "Activity History" },
    ],
  },
] as const;

function MemberNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="space-y-5">
      {MEMBER_NAV_GROUPS.map((group) => (
        <div key={group.group} className="space-y-1">
          <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600">
            {group.group}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active =
                item.href === "/member"
                  ? pathname === "/member"
                  : pathname.startsWith(item.href);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                    className={`flex min-h-11 items-center rounded-md border-l-4 px-3 py-2 text-sm ${
                      active
                        ? "border-emerald-700 bg-slate-900 font-semibold text-white"
                        : "border-transparent font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-100 hover:text-slate-950"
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

export function MemberShell({
  userName,
  userEmail,
  clubName,
  memberType,
  memberTitle,
  children,
}: {
  userName: string;
  userEmail: string;
  clubName: string;
  memberType: string;
  memberTitle?: string | null;
  children: React.ReactNode;
}) {
  const drawerId = useId();
  const hydrated = useHydrated();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasDrawerOpenRef = useRef(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      wasDrawerOpenRef.current = true;
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
      if (wasDrawerOpenRef.current) {
        wasDrawerOpenRef.current = false;
        menuButtonRef.current?.focus();
      }
    }
  }, [drawerOpen]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            ref={menuButtonRef}
            type="button"
            data-hydrated={hydrated ? "true" : "false"}
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            aria-label="Open club navigation menu"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              {clubName} — Club Member Portal
            </p>
            <p className="text-sm text-slate-700">
              Signed in as <strong className="text-slate-900">{userName}</strong> ({userEmail})
              {" · "}
              <span className="font-semibold text-slate-900">{memberType}</span>
              {memberTitle ? ` — ${memberTitle}` : ""}
            </p>
          </div>
        </div>
      </div>

      <dialog
        ref={drawerRef}
        id={drawerId}
        aria-label="Club member navigation drawer"
        onClick={(e) => {
          if (e.target === drawerRef.current) {
            setDrawerOpen(false);
          }
        }}
        onClose={() => {
          if (drawerRef.current) drawerRef.current.returnValue = "";
          setDrawerOpen(false);
          if (wasDrawerOpenRef.current) {
            wasDrawerOpenRef.current = false;
            menuButtonRef.current?.focus();
          }
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-80 max-w-[85vw] overflow-y-auto border-r border-slate-300 bg-white p-4 text-slate-900 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <span className="text-sm font-bold text-slate-900">
            Club Navigation
          </span>
          <button
            type="button"
            autoFocus
            aria-label="Close club navigation menu"
            onClick={() => setDrawerOpen(false)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Mobile club member navigation">
          <MemberNavLinks onNavigate={() => setDrawerOpen(false)} />
        </nav>
      </dialog>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
        <aside className="hidden rounded-lg border border-slate-200 bg-white p-4 shadow-sm lg:block">
          <nav aria-label="Club member navigation">
            <MemberNavLinks />
          </nav>
        </aside>

        <div className="min-w-0 space-y-6">{children}</div>
      </div>
    </div>
  );
}
