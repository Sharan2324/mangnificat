import "server-only";
import crypto from "node:crypto";
import { Resend } from "resend";
import type { EmailDeliveryStatus } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import {
  buildEventUpdateEmailTemplate,
  buildInvitationEmailTemplate,
} from "@/lib/email/templates";
import { getEnv } from "@/lib/env";
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/auth/rate-limit";
import { logger } from "@/lib/logging/logger";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  hasPermission,
  requirePermission,
} from "@/lib/permissions/policy";
import { resolveActiveOrganizingClub } from "./club.service";
import { recordAuditLog } from "./audit.service";

const BATCH_SEND_CONCURRENCY = 1;
const PENDING_RESERVATION_TTL_MS = 5 * 60 * 1000;
const EMAIL_QUOTA_ADVISORY_LOCK_KEY = 9283741;

let quotaReservationChain: Promise<void> = Promise.resolve();

function withQuotaLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = quotaReservationChain.then(fn, fn);
  quotaReservationChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export interface DailyEmailQuotaStatus {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  resetAtIso: string;
}

function getUtcDayWindow(now = new Date()): { startOfDay: Date; resetAt: Date } {
  const startOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const resetAt = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);
  return { startOfDay, resetAt };
}

type QuotaDbClient = Pick<ReturnType<typeof getPrisma>, "emailDeliveryLog">;

export async function getDailyEmailQuotaStatus(
  db?: QuotaDbClient
): Promise<DailyEmailQuotaStatus> {
  const client = db ?? getPrisma();
  const env = getEnv();
  const now = new Date();
  const { startOfDay, resetAt } = getUtcDayWindow(now);
  const activePendingCutoff = new Date(
    Math.max(startOfDay.getTime(), now.getTime() - PENDING_RESERVATION_TTL_MS)
  );

  const usedToday = await client.emailDeliveryLog.count({
    where: {
      attemptedAt: { gte: startOfDay, lt: resetAt },
      OR: [
        { status: "ACCEPTED_BY_PROVIDER" },
        {
          status: { in: ["PENDING", "RETRIED"] },
          attemptedAt: { gte: activePendingCutoff },
        },
      ],
    },
  });

  const dailyLimit = env.EMAIL_DAILY_QUOTA;
  return {
    dailyLimit,
    usedToday,
    remainingToday: Math.max(0, dailyLimit - usedToday),
    resetAtIso: resetAt.toISOString(),
  };
}

function buildQuotaExhaustedMessage(dailyLimit: number): string {
  return `Daily email quota exhausted (${dailyLimit}/day). Remaining emails can be sent after UTC midnight.`;
}

function validateSenderAddress(from: string): { address: string; domain: string } {
  const trimmed = from.trim();
  const angleMatch = trimmed.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>/);
  const address = (angleMatch?.[1] ?? trimmed).trim().toLowerCase();
  const atIndex = address.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === address.length - 1) {
    throw new BadRequestError(
      "EMAIL_FROM must contain a valid sender email address (e.g. Magnificate <noreply@yourdomain.edu>)."
    );
  }
  const domain = address.slice(atIndex + 1);
  if (!domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) {
    throw new BadRequestError(
      "EMAIL_FROM must use a valid verified sender domain."
    );
  }
  return { address, domain };
}

async function reserveDailyEmailLogSlot(input: {
  existingLogId?: string;
  batchKey?: string;
  emailType: "INVITATION" | "EVENT_UPDATE";
  recipientEmail: string;
  recipientName?: string | null;
  subject: string;
  invitationId?: string;
  eventId?: string;
  triggeredById?: string | null;
  isRetry?: boolean;
}): Promise<{ allowed: boolean; logId: string; quota: DailyEmailQuotaStatus }> {
  const prisma = getPrisma();
  return withQuotaLock(() =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${EMAIL_QUOTA_ADVISORY_LOCK_KEY})`;
    const quota = await getDailyEmailQuotaStatus(tx);
    const now = new Date();

    if (quota.remainingToday <= 0) {
      const errorMsg = buildQuotaExhaustedMessage(quota.dailyLimit);
      const logRow = input.existingLogId
        ? await tx.emailDeliveryLog.update({
            where: { id: input.existingLogId },
            data: {
              status: "FAILED",
              attemptCount: { increment: 1 },
              attemptedAt: now,
              subject: input.subject,
              errorMessage: errorMsg,
            },
            select: { id: true },
          })
        : await tx.emailDeliveryLog.create({
            data: {
              ...(input.batchKey ? { batchKey: input.batchKey } : {}),
              emailType: input.emailType,
              recipientEmail: input.recipientEmail,
              recipientName: input.recipientName ?? null,
              subject: input.subject,
              ...(input.invitationId ? { invitationId: input.invitationId } : {}),
              ...(input.eventId ? { eventId: input.eventId } : {}),
              triggeredById: input.triggeredById ?? null,
              status: "FAILED",
              attemptCount: 1,
              attemptedAt: now,
              errorMessage: errorMsg,
            },
            select: { id: true },
          });
      return { allowed: false, logId: logRow.id, quota };
    }

    const activeStatus: EmailDeliveryStatus = input.isRetry ? "RETRIED" : "PENDING";
    const logRow = input.existingLogId
      ? await tx.emailDeliveryLog.update({
          where: { id: input.existingLogId },
          data: {
            status: activeStatus,
            attemptCount: { increment: 1 },
            attemptedAt: now,
            subject: input.subject,
            errorMessage: null,
          },
          select: { id: true },
        })
      : await tx.emailDeliveryLog.create({
          data: {
            ...(input.batchKey ? { batchKey: input.batchKey } : {}),
            emailType: input.emailType,
            recipientEmail: input.recipientEmail,
            recipientName: input.recipientName ?? null,
            subject: input.subject,
            ...(input.invitationId ? { invitationId: input.invitationId } : {}),
            ...(input.eventId ? { eventId: input.eventId } : {}),
            triggeredById: input.triggeredById ?? null,
            status: activeStatus,
            attemptCount: 1,
            attemptedAt: now,
          },
          select: { id: true },
        });

    return {
      allowed: true,
      logId: logRow.id,
      quota: {
        ...quota,
        usedToday: quota.usedToday + 1,
        remainingToday: Math.max(0, quota.remainingToday - 1),
      },
    };
  })
  );
}

export function getResendConfig(): { apiKey: string; from: string; appUrl: string } {
  const env = getEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new BadRequestError(
      "Resend email configuration is missing: set RESEND_API_KEY and EMAIL_FROM in .env"
    );
  }
  return {
    apiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    appUrl: env.APP_URL.replace(/\/$/, ""),
  };
}

function sanitizeProviderError(err: unknown): string {
  if (err instanceof Error) {
    return err.message.slice(0, 240);
  }
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message).slice(0, 240);
  }
  return "Email provider rejected or failed to accept message";
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ id: string }> {
  const resend = new Resend(params.apiKey);
  const response = await resend.emails.send({
    from: params.from,
    to: params.to,
    subject: params.subject,
    html: params.html,
    text: params.text,
  });

  if (response.error) {
    throw new Error(response.error.message || "Resend API error");
  }

  const messageId = response.data?.id;
  if (!messageId) {
    throw new Error("Resend API did not return a message identifier");
  }

  return { id: messageId };
}

export async function sendInvitationEmail(input: {
  invitationId: string;
  recipientEmail: string;
  recipientName?: string | null;
  roleKey: string;
  clubName?: string | null;
  rawToken: string;
  expiresAt: Date;
  triggeredById?: string | null;
  isRetry?: boolean;
}): Promise<{
  status: EmailDeliveryStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
}> {
  const prisma = getPrisma();
  const env = getEnv();
  const normalizedEmail = input.recipientEmail.trim().toLowerCase();
  const acceptUrl = `${env.APP_URL.replace(/\/$/, "")}/invite?token=${encodeURIComponent(input.rawToken)}`;
  const roleLabel =
    input.roleKey === "CLUB_MEMBER"
      ? "Club Member"
      : input.roleKey === "ADMIN"
        ? "Administrator"
        : "Student";

  const rendered = buildInvitationEmailTemplate({
    recipientName: input.recipientName,
    roleLabel,
    clubName: input.clubName,
    acceptUrl,
    expiresAtIso: input.expiresAt.toISOString(),
  });

  const now = new Date();
  const reservation = await reserveDailyEmailLogSlot({
    emailType: "INVITATION",
    recipientEmail: normalizedEmail,
    recipientName: input.recipientName,
    subject: rendered.subject,
    invitationId: input.invitationId,
    triggeredById: input.triggeredById,
    isRetry: input.isRetry,
  });

  if (!reservation.allowed) {
    const quotaError = buildQuotaExhaustedMessage(reservation.quota.dailyLimit);
    await prisma.invitation.update({
      where: { id: input.invitationId },
      data: {
        emailStatus: "FAILED",
        emailLastAttemptAt: now,
        emailAttempts: { increment: 1 },
        emailLastError: quotaError,
      },
    });
    logger.warn("Invitation email blocked by daily quota", {
      invitationId: input.invitationId,
      dailyLimit: reservation.quota.dailyLimit,
    });
    return {
      status: "FAILED",
      providerMessageId: null,
      errorMessage: quotaError,
    };
  }

  try {
    const config = getResendConfig();
    validateSenderAddress(config.from);
    const sent = await sendViaResend({
      apiKey: config.apiKey,
      from: config.from,
      to: normalizedEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    const sentAt = new Date();
    await prisma.$transaction([
      prisma.emailDeliveryLog.update({
        where: { id: reservation.logId },
        data: {
          status: "ACCEPTED_BY_PROVIDER",
          providerMessageId: sent.id,
          errorMessage: null,
        },
      }),
      prisma.invitation.update({
        where: { id: input.invitationId },
        data: {
          emailStatus: "ACCEPTED_BY_PROVIDER",
          emailProviderId: sent.id,
          emailLastAttemptAt: now,
          emailSentAt: sentAt,
          emailAttempts: { increment: 1 },
          emailLastError: null,
        },
      }),
    ]);

    logger.info("Invitation email accepted by Resend", {
      invitationId: input.invitationId,
      providerMessageId: sent.id,
    });

    return {
      status: "ACCEPTED_BY_PROVIDER",
      providerMessageId: sent.id,
      errorMessage: null,
    };
  } catch (err) {
    const safeError = sanitizeProviderError(err);

    await prisma.$transaction([
      prisma.emailDeliveryLog.update({
        where: { id: reservation.logId },
        data: {
          status: "FAILED",
          errorMessage: safeError,
        },
      }),
      prisma.invitation.update({
        where: { id: input.invitationId },
        data: {
          emailStatus: "FAILED",
          emailLastAttemptAt: now,
          emailAttempts: { increment: 1 },
          emailLastError: safeError,
        },
      }),
    ]);

    logger.warn("Invitation email delivery failed", {
      invitationId: input.invitationId,
      error: safeError,
    });

    return {
      status: "FAILED",
      providerMessageId: null,
      errorMessage: safeError,
    };
  }
}

export async function getActiveOrganizingClubEmailRecipients(): Promise<
  Array<{ userId: string; email: string; name: string }>
> {
  const prisma = getPrisma();
  const orgClub = await resolveActiveOrganizingClub(prisma);
  if (!orgClub) {
    return [];
  }

  const memberships = await prisma.clubMembership.findMany({
    where: {
      clubId: orgClub.id,
      isActive: true,
      club: { isActive: true, isOrganizingClub: true },
      user: { status: "ACTIVE" },
    },
    select: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const deduped = new Map<string, { userId: string; email: string; name: string }>();
  for (const row of memberships) {
    const normalized = row.user.email.trim().toLowerCase();
    if (!normalized || deduped.has(normalized)) continue;
    deduped.set(normalized, {
      userId: row.user.id,
      email: normalized,
      name: row.user.name,
    });
  }

  return [...deduped.values()];
}

export async function getEventEmailUpdatePreview(
  actor: AuthUserContext,
  eventId: string
) {
  requirePermission(actor, PERMISSIONS.EVENTS_UPDATE);
  const prisma = getPrisma();

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      slug: true,
      title: true,
      venue: true,
      startsAt: true,
      endsAt: true,
      publicationStatus: true,
      visibility: true,
    },
  });

  if (!event) {
    throw new NotFoundError("Event not found");
  }

  const recipients = await getActiveOrganizingClubEmailRecipients();
  const defaultSubject = `Update: ${event.title}`;
  const defaultMessage = `Please note the latest operational details for ${event.title}.`;
  const env = getEnv();
  const eventUrl =
    event.publicationStatus === "PUBLISHED" && event.visibility === "PUBLIC"
      ? `${env.APP_URL.replace(/\/$/, "")}/events/${encodeURIComponent(event.slug)}`
      : null;

  const preview = buildEventUpdateEmailTemplate({
    eventTitle: event.title,
    subject: defaultSubject,
    message: defaultMessage,
    startsAtIso: event.startsAt.toISOString(),
    endsAtIso: event.endsAt.toISOString(),
    venue: event.venue,
    eventUrl,
    recipientName: "Club Member",
  });

  const recentLogs = await prisma.emailDeliveryLog.findMany({
    where: { eventId: event.id, emailType: "EVENT_UPDATE" },
    orderBy: { attemptedAt: "desc" },
    take: 100,
    select: {
      id: true,
      batchKey: true,
      recipientEmail: true,
      subject: true,
      status: true,
      providerMessageId: true,
      attemptCount: true,
      errorMessage: true,
      attemptedAt: true,
    },
  });

  const quota = await getDailyEmailQuotaStatus();

  return {
    event,
    recipientCount: recipients.length,
    quota,
    defaultSubject,
    defaultMessage,
    previewHtml: preview.html,
    previewText: preview.text,
    recentLogs,
  };
}

export async function sendEventUpdateBatchForAdmin(input: {
  actor: AuthUserContext;
  eventId: string;
  subject: string;
  message: string;
  batchKey?: string;
  idempotencyKey?: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.EVENTS_UPDATE);

  await enforceRateLimit({
    key: `admin:event-email:${input.actor.id}`,
    maxAttempts: 10,
    windowSeconds: 300,
    message: "Too many event email update requests. Please wait a few minutes.",
  });

  const prisma = getPrisma();
  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    select: {
      id: true,
      slug: true,
      title: true,
      venue: true,
      startsAt: true,
      endsAt: true,
      publicationStatus: true,
      visibility: true,
    },
  });

  if (!event) {
    throw new NotFoundError("Event not found");
  }

  const config = getResendConfig();
  validateSenderAddress(config.from);

  const isBatchRetry = Boolean(input.batchKey);
  const effectiveBatchKey =
    input.batchKey ?? input.idempotencyKey ?? crypto.randomUUID();

  if (!isBatchRetry && input.idempotencyKey) {
    const existingBatch = await prisma.emailDeliveryLog.findFirst({
      where: {
        eventId: event.id,
        emailType: "EVENT_UPDATE",
        batchKey: input.idempotencyKey,
      },
      select: { id: true },
    });
    if (existingBatch) {
      throw new ConflictError(
        "This event update submission has already been processed."
      );
    }
  }

  const recipients = await getActiveOrganizingClubEmailRecipients();
  if (recipients.length === 0) {
    throw new BadRequestError(
      "No active organizing-club members with active accounts were found to notify."
    );
  }

  const existingLogsByEmail = new Map<
    string,
    { id: string; status: EmailDeliveryStatus; attemptCount: number }
  >();
  if (isBatchRetry) {
    const previous = await prisma.emailDeliveryLog.findMany({
      where: {
        eventId: event.id,
        emailType: "EVENT_UPDATE",
        batchKey: effectiveBatchKey,
      },
      select: { id: true, recipientEmail: true, status: true, attemptCount: true },
    });
    if (previous.length === 0) {
      throw new NotFoundError("Specified event email batch was not found");
    }
    for (const p of previous) {
      existingLogsByEmail.set(p.recipientEmail.toLowerCase(), {
        id: p.id,
        status: p.status,
        attemptCount: p.attemptCount,
      });
    }
  }

  const eventUrl =
    event.publicationStatus === "PUBLISHED" && event.visibility === "PUBLIC"
      ? `${config.appUrl}/events/${encodeURIComponent(event.slug)}`
      : null;

  const preQuota = await getDailyEmailQuotaStatus();
  if (preQuota.remainingToday <= 0) {
    await recordAuditLog({
      actorUserId: input.actor.id,
      actorRole: input.actor.roles.join(","),
      action: "event.email_update_quota_exhausted",
      targetType: "Event",
      targetId: event.id,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: {
        batchKey: effectiveBatchKey,
        dailyLimit: preQuota.dailyLimit,
        usedToday: preQuota.usedToday,
        resetAtIso: preQuota.resetAtIso,
      },
    });
    throw new AppError({
      message: buildQuotaExhaustedMessage(preQuota.dailyLimit),
      statusCode: 429,
      code: "RATE_LIMITED",
    });
  }

  let acceptedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let quotaExhaustedCount = 0;
  const results: Array<{
    recipientEmail: string;
    status: EmailDeliveryStatus;
    providerMessageId: string | null;
    errorMessage: string | null;
  }> = [];

  const queue = [...recipients];

  async function processOne(recipient: {
    userId: string;
    email: string;
    name: string;
  }) {
    const existing = existingLogsByEmail.get(recipient.email);
    if (existing && existing.status === "ACCEPTED_BY_PROVIDER") {
      skippedCount += 1;
      results.push({
        recipientEmail: recipient.email,
        status: "ACCEPTED_BY_PROVIDER",
        providerMessageId: null,
        errorMessage: null,
      });
      return;
    }

    const rendered = buildEventUpdateEmailTemplate({
      eventTitle: event!.title,
      subject: input.subject,
      message: input.message,
      startsAtIso: event!.startsAt.toISOString(),
      endsAtIso: event!.endsAt.toISOString(),
      venue: event!.venue,
      eventUrl,
      recipientName: recipient.name,
    });

    const reservation = await reserveDailyEmailLogSlot({
      existingLogId: existing?.id,
      batchKey: effectiveBatchKey,
      emailType: "EVENT_UPDATE",
      recipientEmail: recipient.email,
      recipientName: recipient.name,
      subject: rendered.subject,
      eventId: event!.id,
      triggeredById: input.actor.id,
      isRetry: Boolean(existing),
    });

    if (!reservation.allowed) {
      const quotaErr = buildQuotaExhaustedMessage(reservation.quota.dailyLimit);
      failedCount += 1;
      quotaExhaustedCount += 1;
      results.push({
        recipientEmail: recipient.email,
        status: "FAILED",
        providerMessageId: null,
        errorMessage: quotaErr,
      });
      return;
    }

    try {
      const sent = await sendViaResend({
        apiKey: config.apiKey,
        from: config.from,
        to: recipient.email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });

      await prisma.emailDeliveryLog.update({
        where: { id: reservation.logId },
        data: {
          status: "ACCEPTED_BY_PROVIDER",
          providerMessageId: sent.id,
          errorMessage: null,
        },
      });
      acceptedCount += 1;
      results.push({
        recipientEmail: recipient.email,
        status: "ACCEPTED_BY_PROVIDER",
        providerMessageId: sent.id,
        errorMessage: null,
      });
    } catch (err) {
      const safeError = sanitizeProviderError(err);
      await prisma.emailDeliveryLog.update({
        where: { id: reservation.logId },
        data: {
          status: "FAILED",
          errorMessage: safeError,
        },
      });
      failedCount += 1;
      results.push({
        recipientEmail: recipient.email,
        status: "FAILED",
        providerMessageId: null,
        errorMessage: safeError,
      });
    }
  }

  const workers = Array.from(
    { length: Math.min(BATCH_SEND_CONCURRENCY, queue.length) },
    async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (next) {
          await processOne(next);
        }
      }
    }
  );
  await Promise.all(workers);

  await recordAuditLog({
    actorUserId: input.actor.id,
    actorRole: input.actor.roles.join(","),
    action: isBatchRetry ? "event.email_update_retried" : "event.email_update_sent",
    targetType: "Event",
    targetId: event.id,
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      batchKey: effectiveBatchKey,
      totalRecipients: recipients.length,
      acceptedCount,
      failedCount,
      skippedCount,
      quotaExhaustedCount,
    },
  });

  const quota = await getDailyEmailQuotaStatus();

  return {
    batchKey: effectiveBatchKey,
    totalRecipients: recipients.length,
    acceptedCount,
    failedCount,
    skippedCount,
    quotaExhaustedCount,
    quota,
    results,
  };
}

export async function sendAdminTestEmail(input: {
  actor: AuthUserContext;
  recipientEmail: string;
  templateType: "INVITATION" | "EVENT_UPDATE";
  eventId?: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  if (
    !hasPermission(input.actor, PERMISSIONS.EVENTS_UPDATE) &&
    !hasPermission(input.actor, PERMISSIONS.INVITATIONS_CREATE)
  ) {
    requirePermission(input.actor, PERMISSIONS.EVENTS_UPDATE);
  }

  await enforceRateLimit({
    key: `admin:email-test:${input.actor.id}`,
    maxAttempts: 10,
    windowSeconds: 300,
    message: "Too many test email requests. Please wait a few minutes.",
  });

  const config = getResendConfig();
  const sender = validateSenderAddress(config.from);
  const normalizedRecipient = input.recipientEmail.trim().toLowerCase();
  const prisma = getPrisma();

  let rendered: { subject: string; html: string; text: string };
  if (input.templateType === "INVITATION") {
    const acceptUrl = `${config.appUrl}/invite?token=test-preview-token-not-valid`;
    rendered = buildInvitationEmailTemplate({
      recipientName: input.actor.name,
      roleLabel: "Club Member (Test Preview)",
      clubName: "Magnificate Organizing Club",
      acceptUrl,
      expiresAtIso: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    });
  } else {
    const event = input.eventId
      ? await prisma.event.findUnique({
          where: { id: input.eventId },
          select: {
            slug: true,
            title: true,
            venue: true,
            startsAt: true,
            endsAt: true,
            publicationStatus: true,
            visibility: true,
          },
        })
      : null;
    const title = event?.title ?? "Magnificate Christmas 2026 Test Event";
    const startsAtIso = (event?.startsAt ?? new Date("2026-12-01T10:00:00+05:30")).toISOString();
    const endsAtIso = (event?.endsAt ?? new Date("2026-12-01T12:00:00+05:30")).toISOString();
    const eventUrl =
      event && event.publicationStatus === "PUBLISHED" && event.visibility === "PUBLIC"
        ? `${config.appUrl}/events/${encodeURIComponent(event.slug)}`
        : null;

    rendered = buildEventUpdateEmailTemplate({
      eventTitle: title,
      subject: `[Test] Update: ${title}`,
      message:
        "This is a single-recipient Resend configuration test from the Magnificate Admin Portal. No member list was emailed.",
      startsAtIso,
      endsAtIso,
      venue: event?.venue ?? "Main Auditorium",
      eventUrl,
      recipientName: input.actor.name,
    });
  }

  const reservation = await reserveDailyEmailLogSlot({
    emailType: input.templateType,
    recipientEmail: normalizedRecipient,
    recipientName: input.actor.name,
    subject: rendered.subject,
    ...(input.eventId ? { eventId: input.eventId } : {}),
    triggeredById: input.actor.id,
  });

  if (!reservation.allowed) {
    throw new AppError({
      message: buildQuotaExhaustedMessage(reservation.quota.dailyLimit),
      statusCode: 429,
      code: "RATE_LIMITED",
    });
  }

  try {
    const sent = await sendViaResend({
      apiKey: config.apiKey,
      from: config.from,
      to: normalizedRecipient,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    await prisma.emailDeliveryLog.update({
      where: { id: reservation.logId },
      data: {
        status: "ACCEPTED_BY_PROVIDER",
        providerMessageId: sent.id,
        errorMessage: null,
      },
    });

    await recordAuditLog({
      actorUserId: input.actor.id,
      actorRole: input.actor.roles.join(","),
      action: "admin.email_test_sent",
      targetType: "EmailDeliveryLog",
      targetId: reservation.logId,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: {
        templateType: input.templateType,
        senderDomain: sender.domain,
        providerMessageId: sent.id,
      },
    });

    const quota = await getDailyEmailQuotaStatus();
    return {
      status: "ACCEPTED_BY_PROVIDER" as const,
      providerMessageId: sent.id,
      senderAddress: sender.address,
      senderDomain: sender.domain,
      recipientEmail: normalizedRecipient,
      templateType: input.templateType,
      quota,
    };
  } catch (err) {
    const safeError = sanitizeProviderError(err);
    await prisma.emailDeliveryLog.update({
      where: { id: reservation.logId },
      data: {
        status: "FAILED",
        errorMessage: safeError,
      },
    });
    throw new BadRequestError(`Test email delivery failed: ${safeError}`);
  }
}

export async function listEmailDeliveryHistoryAdmin(
  actor: AuthUserContext,
  filters?: { eventId?: string; emailType?: "INVITATION" | "EVENT_UPDATE"; limit?: number }
) {
  if (
    !hasPermission(actor, PERMISSIONS.INVITATIONS_READ) &&
    !hasPermission(actor, PERMISSIONS.EVENTS_READ_ALL) &&
    !hasPermission(actor, PERMISSIONS.AUDIT_READ)
  ) {
    requirePermission(actor, PERMISSIONS.AUDIT_READ);
  }

  const prisma = getPrisma();
  return prisma.emailDeliveryLog.findMany({
    where: {
      ...(filters?.eventId ? { eventId: filters.eventId } : {}),
      ...(filters?.emailType ? { emailType: filters.emailType } : {}),
    },
    orderBy: { attemptedAt: "desc" },
    take: Math.min(Math.max(filters?.limit ?? 50, 1), 150),
    select: {
      id: true,
      batchKey: true,
      emailType: true,
      recipientEmail: true,
      recipientName: true,
      subject: true,
      invitationId: true,
      eventId: true,
      providerMessageId: true,
      status: true,
      attemptCount: true,
      errorMessage: true,
      attemptedAt: true,
      updatedAt: true,
    },
  });
}
