"use client";

import { useEffect, useMemo, useState } from "react";
import { buildEventUpdateEmailTemplate } from "@/lib/email/templates";
import { formatIstDateTime } from "@/lib/format/date";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { ConfirmDialog, ResponsiveTable, StatusBanner, apiFetch } from "./admin-ui";

interface EmailLogItem {
  id: string;
  batchKey: string | null;
  recipientEmail: string;
  subject: string;
  status: "PENDING" | "ACCEPTED_BY_PROVIDER" | "FAILED" | "RETRIED";
  providerMessageId: string | null;
  attemptCount: number;
  errorMessage: string | null;
  attemptedAt: string;
}

interface QuotaStatus {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  resetAtIso: string;
}

interface PreviewResponse {
  event: {
    id: string;
    slug: string;
    title: string;
    venue: string | null;
    startsAt: string;
    endsAt: string;
    publicationStatus: string;
    visibility: string;
  };
  recipientCount: number;
  quota: QuotaStatus;
  defaultSubject: string;
  defaultMessage: string;
  recentLogs: EmailLogItem[];
}

interface BatchResult {
  batchKey: string;
  totalRecipients: number;
  acceptedCount: number;
  failedCount: number;
  skippedCount: number;
  quotaExhaustedCount: number;
  quota: QuotaStatus;
}

export function EventEmailUpdatePanel({
  eventId,
  onClose,
}: {
  eventId: string;
  onClose: () => void;
}) {
  const hydrated = useHydrated();
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [data, setData] = useState<PreviewResponse | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [lastBatch, setLastBatch] = useState<BatchResult | null>(null);
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string | null>(
    null
  );
  const [testRecipient, setTestRecipient] = useState("");
  const [testTemplate, setTestTemplate] = useState<"EVENT_UPDATE" | "INVITATION">(
    "EVENT_UPDATE"
  );
  const [testingEmail, setTestingEmail] = useState(false);

  async function loadPreview(preserveDraft = false) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PreviewResponse>(
        `/api/admin/events/${eventId}/email-update`
      );
      setData(res);
      if (!preserveDraft) {
        setSubject(res.defaultSubject);
        setMessage(res.defaultMessage);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load email preview"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await apiFetch<PreviewResponse>(
          `/api/admin/events/${eventId}/email-update`
        );
        if (!active) return;
        setData(res);
        setSubject(res.defaultSubject);
        setMessage(res.defaultMessage);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load email preview"
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [eventId]);

  const livePreview = useMemo(() => {
    if (!data) return null;
    return buildEventUpdateEmailTemplate({
      eventTitle: data.event.title,
      subject: subject.trim() || data.defaultSubject,
      message: message.trim() || data.defaultMessage,
      startsAtIso: data.event.startsAt,
      endsAtIso: data.event.endsAt,
      venue: data.event.venue,
      recipientName: "Club Member",
    });
  }, [data, subject, message]);

  async function executeSend(batchKey?: string) {
    if (!data) return;
    setSending(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await apiFetch<BatchResult>(
        `/api/admin/events/${data.event.id}/email-update`,
        {
          method: "POST",
          body: JSON.stringify({
            subject: subject.trim(),
            message: message.trim(),
            ...(batchKey ? { batchKey } : {}),
            ...(!batchKey && pendingIdempotencyKey
              ? { idempotencyKey: pendingIdempotencyKey }
              : {}),
          }),
        }
      );
      setLastBatch(result);
      setConfirmOpen(false);
      setPendingIdempotencyKey(null);
      if (result.failedCount === 0) {
        setSuccess(
          `Accepted by Resend for ${result.acceptedCount} recipient(s)${
            result.skippedCount > 0
              ? ` (${result.skippedCount} already accepted skipped)`
              : ""
          }. Daily quota remaining: ${result.quota.remainingToday}/${result.quota.dailyLimit}.`
        );
      } else if (result.quotaExhaustedCount > 0) {
        setError(
          `Quota limit reached: ${result.acceptedCount} accepted by Resend, ${result.quotaExhaustedCount} deferred due to daily quota exhaustion (${result.quota.remainingToday}/${result.quota.dailyLimit} remaining today), ${result.failedCount - result.quotaExhaustedCount} other failure(s). Remaining recipients can be retried on a later day.`
        );
      } else {
        setError(
          `Partial send: ${result.acceptedCount} accepted by Resend, ${result.failedCount} failed. You can safely retry only the failed recipients.`
        );
      }
      await loadPreview(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send event update email"
      );
      setConfirmOpen(false);
    } finally {
      setSending(false);
    }
  }

  async function executeTestSend(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setTestingEmail(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{
        providerMessageId: string;
        senderAddress: string;
        recipientEmail: string;
        templateType: string;
        quota: QuotaStatus;
      }>("/api/admin/email-test", {
        method: "POST",
        body: JSON.stringify({
          recipientEmail: testRecipient.trim(),
          templateType: testTemplate,
          eventId: data.event.id,
        }),
      });
      setSuccess(
        `Test ${res.templateType} email accepted by Resend (ID: ${res.providerMessageId}) from ${res.senderAddress} to ${res.recipientEmail}. Daily quota remaining: ${res.quota.remainingToday}/${res.quota.dailyLimit}.`
      );
      await loadPreview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send test email");
    } finally {
      setTestingEmail(false);
    }
  }

  return (
    <section
      aria-labelledby="event-email-heading"
      className="space-y-5 rounded-lg border border-blue-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2
            id="event-email-heading"
            className="text-lg font-bold text-slate-900"
          >
            Send Event Email Update
          </h2>
          <p className="text-xs text-slate-600">
            Manual Resend delivery strictly to active organizing-club members (individual messages, no shared CC).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
        >
          Close
        </button>
      </div>

      <StatusBanner error={error} success={success} />

      {loading && !data ? (
        <p className="text-sm text-slate-700">Loading event details and recipient count...</p>
      ) : data ? (
        <div className="space-y-5">
          <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm md:grid-cols-4">
            <div>
              <p className="text-xs font-medium text-slate-600">Event</p>
              <p className="font-semibold text-slate-900">{data.event.title}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">When</p>
              <p className="text-slate-900">{formatIstDateTime(data.event.startsAt)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">Venue</p>
              <p className="text-slate-900">{data.event.venue || "TBD"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">Target Recipients</p>
              <p className="font-semibold text-slate-900">
                {data.recipientCount} active organizing-club member(s)
              </p>
              <p className="mt-0.5 text-xs text-slate-700">
                Daily quota: {data.quota.remainingToday}/{data.quota.dailyLimit} remaining today ({data.quota.usedToday} used)
              </p>
            </div>
          </div>

          {data.quota.remainingToday === 0 ? (
            <p className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-xs font-medium text-red-900">
              Daily email quota exhausted ({data.quota.usedToday}/{data.quota.dailyLimit} used today). Sending is paused until UTC midnight.
            </p>
          ) : data.recipientCount > data.quota.remainingToday ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950">
              Quota notice: {data.recipientCount} active member(s) exceed today&apos;s remaining quota ({data.quota.remainingToday}). At most {data.quota.remainingToday} recipient(s) can be emailed today; remaining recipients will be recorded as quota-exhausted and can be retried on a later day.
            </p>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="ev-email-subject"
                  className="text-sm font-medium text-slate-900"
                >
                  Email subject
                </label>
                <input
                  id="ev-email-subject"
                  required
                  minLength={3}
                  maxLength={160}
                  disabled={!hydrated || sending}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="ev-email-message"
                  className="text-sm font-medium text-slate-900"
                >
                  Event information / update message
                </label>
                <textarea
                  id="ev-email-message"
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={6}
                  disabled={!hydrated || sending}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 text-slate-900"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={
                    !hydrated ||
                    sending ||
                    data.recipientCount === 0 ||
                    data.quota.remainingToday === 0 ||
                    subject.trim().length < 3 ||
                    message.trim().length < 10
                  }
                  onClick={() => {
                    setPendingIdempotencyKey(crypto.randomUUID());
                    setConfirmOpen(true);
                  }}
                  className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {sending ? "Sending via Resend..." : "Send to Members"}
                </button>

                {lastBatch && lastBatch.failedCount > 0 && (
                  <button
                    type="button"
                    disabled={!hydrated || sending}
                    onClick={() => void executeSend(lastBatch.batchKey)}
                    className="inline-flex min-h-11 items-center rounded-md border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60"
                  >
                    Retry failed recipients ({lastBatch.failedCount})
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-900">
                Email Preview (Subject: {livePreview?.subject})
              </p>
              <iframe
                title="Event Update Email Preview"
                sandbox=""
                srcDoc={livePreview?.html ?? ""}
                className="h-80 w-full rounded-md border border-slate-300 bg-slate-50"
              />
            </div>
          </div>

          <form
            onSubmit={executeTestSend}
            className="rounded-md border border-slate-200 bg-slate-50 p-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Send Single-Recipient Test Email
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Verify sender configuration and rendered template with one admin-controlled address (does not email the member list).
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div className="min-w-60 flex-1">
                <label
                  htmlFor="test-email-recipient"
                  className="text-xs font-medium text-slate-900"
                >
                  Test recipient email
                </label>
                <input
                  id="test-email-recipient"
                  type="email"
                  required
                  disabled={!hydrated || testingEmail}
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="admin@college.edu"
                  className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="test-email-template"
                  className="text-xs font-medium text-slate-900"
                >
                  Template
                </label>
                <select
                  id="test-email-template"
                  disabled={!hydrated || testingEmail}
                  value={testTemplate}
                  onChange={(e) =>
                    setTestTemplate(
                      e.target.value as "EVENT_UPDATE" | "INVITATION"
                    )
                  }
                  className="form-control mt-1 rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="EVENT_UPDATE">Event Update Template</option>
                  <option value="INVITATION">Invitation Preview Template</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={
                  !hydrated ||
                  testingEmail ||
                  data.quota.remainingToday === 0 ||
                  !testRecipient.trim()
                }
                className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
              >
                {testingEmail ? "Sending test..." : "Send Test Email"}
              </button>
            </div>
          </form>

          <ResponsiveTable
            caption={`Event Email History (${data.recentLogs.length})`}
            rows={data.recentLogs}
            rowKey={(log) => log.id}
            emptyMessage="No event update emails sent for this event yet."
            columns={[
              {
                key: "recipient",
                header: "Recipient",
                render: (log) => (
                  <div>
                    <p className="font-medium text-slate-900">{log.recipientEmail}</p>
                    <p className="text-xs text-slate-600">{log.subject}</p>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (log) => (
                  <div>
                    <p className="font-medium text-slate-900">
                      {log.status === "ACCEPTED_BY_PROVIDER"
                        ? "Accepted by Resend"
                        : log.status}
                    </p>
                    {log.providerMessageId && (
                      <p className="font-mono text-xs text-slate-600">
                        {log.providerMessageId}
                      </p>
                    )}
                    {log.errorMessage && (
                      <p className="text-xs text-red-700">{log.errorMessage}</p>
                    )}
                  </div>
                ),
              },
              {
                key: "time",
                header: "Attempted",
                render: (log) =>
                  `${formatIstDateTime(log.attemptedAt)} (${log.attemptCount}x)`,
              },
            ]}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title="Send event update email?"
        description={`Send "${subject.trim()}" individually via Resend to ${
          data?.recipientCount ?? 0
        } active organizing-club member(s)?`}
        confirmLabel={`Send to ${data?.recipientCount ?? 0} member(s)`}
        busy={sending}
        onCancel={() => {
          setConfirmOpen(false);
          setPendingIdempotencyKey(null);
        }}
        onConfirm={() => void executeSend()}
      />
    </section>
  );
}
