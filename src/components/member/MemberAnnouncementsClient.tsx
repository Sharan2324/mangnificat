"use client";

import { formatIstDateTime } from "@/lib/format/date";

export interface MemberAnnouncementRow {
  id: string;
  title: string;
  body: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  audience: "PUBLIC" | "STUDENTS" | "CLUB_MEMBERS" | "ALL_INTERNAL";
  pinned: boolean;
  publishAt: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
}

export function MemberAnnouncementsClient({
  announcements,
}: {
  announcements: MemberAnnouncementRow[];
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Internal Club Announcements
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Published briefings addressed to organizing club members, internal staff, and public bulletins.
        </p>
      </div>

      {announcements.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700">
          No published internal announcements available right now.
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((item) => (
            <article
              key={item.id}
              className={`space-y-2 rounded-lg border bg-white p-5 shadow-sm ${
                item.priority === "URGENT"
                  ? "border-red-300"
                  : item.pinned
                    ? "border-emerald-300"
                    : "border-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">{item.title}</h2>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  {item.pinned && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-950">
                      Pinned
                    </span>
                  )}
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-900">
                    {item.priority}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                    {item.audience}
                  </span>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm text-slate-800">{item.body}</p>
              <p className="text-xs text-slate-600">
                Posted by {item.createdBy?.name ?? "Organizing Admin"} ·{" "}
                {formatIstDateTime(item.publishAt ?? item.createdAt)}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
