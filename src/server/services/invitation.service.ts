import "server-only";
import { Prisma } from "@/generated/prisma/client";
import {
  generateOpaqueToken,
  hashPassword,
  hashSecretToken,
} from "@/lib/auth/crypto";
import { recordDevInvitationDelivery } from "@/lib/auth/dev-mailbox";
import { enforceRateLimit } from "@/lib/auth/rate-limit";
import { getPrisma } from "@/lib/db/prisma";
import { getEnv } from "@/lib/env";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { PERMISSIONS, type RoleKey } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  hasPermission,
  hasRole,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  acceptInvitationSchema,
  createInvitationSchema,
} from "@/lib/validation/schemas";
import { recordAuditLog } from "./audit.service";
import { sendInvitationEmail } from "./email.service";

export async function createInvitation(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.INVITATIONS_CREATE);

  const data = createInvitationSchema.parse(input.payload);
  const prisma = getPrisma();

  if (data.roleKey === "ADMIN") {
    if (
      !hasRole(input.actor, "ADMIN") ||
      !hasPermission(input.actor, PERMISSIONS.ROLES_MANAGE)
    ) {
      throw new ForbiddenError(
        "Only an administrator with role management permissions can invite another administrator"
      );
    }
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(rawToken, "invitation");
  const expiresAt = new Date(Date.now() + data.expiresInHours * 60 * 60 * 1000);

  const invitation = await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    if (existingUser) {
      throw new ConflictError("An account with this email address already exists");
    }

    if (data.studentIdentifier) {
      const duplicateSid = await tx.user.findUnique({
        where: { studentIdentifier: data.studentIdentifier },
        select: { id: true },
      });
      if (duplicateSid) {
        throw new ConflictError(
          "An account with this student identifier already exists"
        );
      }
    }

    const role = await tx.role.findUnique({
      where: { key: data.roleKey },
    });
    if (!role) {
      throw new NotFoundError(`Role ${data.roleKey} is not configured`);
    }

    if (data.clubId) {
      const club = await tx.club.findUnique({
        where: { id: data.clubId },
        select: { id: true, isActive: true, isOrganizingClub: true },
      });
      if (!club || !club.isActive) {
        throw new NotFoundError("Specified club does not exist or is inactive");
      }
      if (!club.isOrganizingClub) {
        throw new BadRequestError(
          "Invitations can only assign membership to the active organizing club"
        );
      }
    }

    const superseded = await tx.invitation.updateMany({
      where: {
        email: data.email,
        status: "PENDING",
      },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revokedById: input.actor.id,
      },
    });

    const created = await tx.invitation.create({
      data: {
        email: data.email,
        inviteeName: data.inviteeName ?? null,
        studentIdentifier: data.studentIdentifier ?? null,
        department: data.department ?? null,
        yearOfStudy: data.yearOfStudy ?? null,
        tokenHash,
        roleId: role.id,
        clubId: data.clubId ?? null,
        clubMemberType: data.clubMemberType ?? null,
        intendedResponsibilities: data.intendedResponsibilities
          ? (data.intendedResponsibilities as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        status: "PENDING",
        expiresAt,
        createdById: input.actor.id,
      },
      include: {
        role: true,
        club: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "invitation.created",
        targetType: "Invitation",
        targetId: created.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          email: created.email,
          roleKey: created.role.key,
          expiresAt: created.expiresAt.toISOString(),
          supersededPendingCount: superseded.count,
        },
      },
      tx
    );

    return created;
  });

  recordDevInvitationDelivery({
    invitationId: invitation.id,
    email: invitation.email,
    roleKey: invitation.role.key,
    rawToken,
    acceptPath: `/invite?token=${encodeURIComponent(rawToken)}`,
    expiresAt: invitation.expiresAt.toISOString(),
  });

  const env = getEnv();
  const emailDelivery =
    env.NODE_ENV !== "test" ||
    Boolean(env.RESEND_API_KEY) ||
    Boolean(env.EMAIL_FROM)
      ? await sendInvitationEmail({
          invitationId: invitation.id,
          recipientEmail: invitation.email,
          recipientName: invitation.inviteeName,
          roleKey: invitation.role.key,
          clubName: invitation.club?.name ?? null,
          rawToken,
          expiresAt: invitation.expiresAt,
          triggeredById: input.actor.id,
          isRetry: false,
        })
      : {
          status: "PENDING" as const,
          providerMessageId: null,
          errorMessage: null,
        };

  return {
    invitation: {
      id: invitation.id,
      email: invitation.email,
      inviteeName: invitation.inviteeName,
      studentIdentifier: invitation.studentIdentifier,
      roleKey: invitation.role.key as RoleKey,
      clubId: invitation.clubId,
      clubMemberType: invitation.clubMemberType,
      status: invitation.status,
      emailStatus: emailDelivery.status,
      emailProviderId: emailDelivery.providerMessageId,
      emailLastError: emailDelivery.errorMessage,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    },
    emailDelivery,
    rawToken,
  };
}

export async function listInvitations(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.INVITATIONS_READ);
  const prisma = getPrisma();

  const items = await prisma.invitation.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      role: true,
      club: true,
      createdBy: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  return items.map((inv) => ({
    id: inv.id,
    email: inv.email,
    inviteeName: inv.inviteeName,
    studentIdentifier: inv.studentIdentifier,
    roleKey: inv.role.key as RoleKey,
    clubName: inv.club?.name ?? null,
    status: inv.status,
    emailStatus: inv.emailStatus,
    emailProviderId: inv.emailProviderId,
    emailLastAttemptAt: inv.emailLastAttemptAt,
    emailSentAt: inv.emailSentAt,
    emailAttempts: inv.emailAttempts,
    emailLastError: inv.emailLastError,
    expiresAt: inv.expiresAt,
    acceptedAt: inv.acceptedAt,
    revokedAt: inv.revokedAt,
    createdAt: inv.createdAt,
    createdBy: inv.createdBy,
  }));
}

export async function inspectInvitationToken(
  rawToken: string,
  ipAddress?: string | null
) {
  await enforceRateLimit({
    key: `invite-validate:ip:${ipAddress ?? "unknown"}`,
    maxAttempts: 30,
    windowSeconds: 900,
    message: "Too many invitation validation attempts. Please try again later.",
  });

  if (!rawToken || rawToken.trim().length < 16) {
    throw new BadRequestError("Invalid invitation token");
  }
  const prisma = getPrisma();
  const tokenHash = hashSecretToken(rawToken.trim(), "invitation");
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash },
    include: {
      role: true,
      club: true,
    },
  });

  if (!invitation) {
    throw new NotFoundError("Invitation token is invalid or unrecognized");
  }

  if (invitation.status === "REVOKED") {
    throw new BadRequestError("This invitation has been revoked");
  }
  if (invitation.status === "ACCEPTED" || invitation.acceptedAt) {
    throw new ConflictError("This invitation has already been accepted");
  }
  if (invitation.status === "EXPIRED" || invitation.expiresAt <= new Date()) {
    if (invitation.status === "PENDING") {
      await prisma.invitation.updateMany({
        where: { id: invitation.id, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
    }
    throw new BadRequestError("This invitation has expired");
  }

  return {
    id: invitation.id,
    email: invitation.email,
    inviteeName: invitation.inviteeName,
    studentIdentifier: invitation.studentIdentifier,
    department: invitation.department,
    yearOfStudy: invitation.yearOfStudy,
    roleKey: invitation.role.key as RoleKey,
    clubName: invitation.club?.name ?? null,
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptInvitation(input: {
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  await enforceRateLimit({
    key: `invite-accept:ip:${input.ipAddress ?? "unknown"}`,
    maxAttempts: 20,
    windowSeconds: 900,
    message: "Too many invitation acceptance attempts. Please try again later.",
  });

  const data = acceptInvitationSchema.parse(input.payload);
  const prisma = getPrisma();
  const tokenHash = hashSecretToken(data.token, "invitation");
  const passwordHash = await hashPassword(data.password);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { tokenHash },
      include: { role: true },
    });

    if (!invitation) {
      throw new NotFoundError("Invitation token is invalid or unrecognized");
    }
    if (invitation.status === "REVOKED") {
      throw new BadRequestError("This invitation has been revoked");
    }
    if (invitation.status === "ACCEPTED" || invitation.acceptedAt) {
      throw new ConflictError("This invitation has already been used");
    }
    if (invitation.status === "EXPIRED" || invitation.expiresAt <= now) {
      await tx.invitation.updateMany({
        where: { id: invitation.id, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestError("This invitation has expired");
    }

    const existingEmail = await tx.user.findUnique({
      where: { email: invitation.email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new ConflictError("An account for this invitation email already exists");
    }

    const claimed = await tx.invitation.updateMany({
      where: {
        id: invitation.id,
        status: "PENDING",
        acceptedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: now,
      },
    });

    if (claimed.count !== 1) {
      throw new ConflictError("This invitation is no longer available");
    }

    // Admin-supplied identity fields on the invitation cannot be overridden by the invitee.
    const resolvedStudentIdentifier =
      invitation.studentIdentifier ?? data.studentIdentifier ?? null;
    const resolvedDepartment = invitation.department ?? data.department ?? null;
    const resolvedYear = invitation.yearOfStudy ?? data.yearOfStudy ?? null;

    const user = await tx.user.create({
      data: {
        email: invitation.email,
        name: data.name,
        passwordHash,
        studentIdentifier: resolvedStudentIdentifier,
        department: resolvedDepartment,
        yearOfStudy: resolvedYear,
        phone: data.phone ?? null,
        status: "ACTIVE",
        emailVerifiedAt: now,
      },
    });

    await tx.invitation.update({
      where: { id: invitation.id },
      data: { acceptedUserId: user.id },
    });

    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: invitation.roleId,
        assignedById: invitation.createdById,
      },
    });

    if (invitation.clubId && invitation.role.key === "CLUB_MEMBER") {
      const membership = await tx.clubMembership.create({
        data: {
          clubId: invitation.clubId,
          userId: user.id,
          memberType: invitation.clubMemberType ?? "ORGANIZING_TEAM",
          assignedById: invitation.createdById,
        },
      });

      if (Array.isArray(invitation.intendedResponsibilities)) {
        const seenCodes = new Set<string>();
        for (const rawResp of invitation.intendedResponsibilities) {
          if (typeof rawResp === "string" && rawResp.trim()) {
            const code = rawResp.trim().toUpperCase().replace(/\s+/g, "_");
            if (seenCodes.has(code)) continue;
            seenCodes.add(code);
            await tx.memberResponsibility.create({
              data: {
                clubMembershipId: membership.id,
                code,
                label: rawResp.trim(),
                grantedById: invitation.createdById,
              },
            });
          }
        }
      }
    }

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: invitation.role.key,
        action: "invitation.accepted",
        targetType: "User",
        targetId: user.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          invitationId: invitation.id,
          assignedRole: invitation.role.key,
        },
      },
      tx
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        roleKey: invitation.role.key as RoleKey,
      },
    };
  });
}

export async function revokeInvitation(input: {
  actor: AuthUserContext;
  invitationId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.INVITATIONS_REVOKE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.invitation.findUnique({
      where: { id: input.invitationId },
    });
    if (!existing) {
      throw new NotFoundError("Invitation not found");
    }
    if (existing.status !== "PENDING") {
      throw new ConflictError(
        `Cannot revoke invitation with status ${existing.status}`
      );
    }

    const updated = await tx.invitation.update({
      where: { id: existing.id },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revokedById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "invitation.revoked",
        targetType: "Invitation",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { email: updated.email },
      },
      tx
    );

    return updated;
  });
}

export async function resendInvitationEmail(input: {
  actor: AuthUserContext;
  invitationId: string;
  forceRotate?: boolean;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.INVITATIONS_CREATE);

  await enforceRateLimit({
    key: `admin:invite-resend:${input.actor.id}`,
    maxAttempts: 20,
    windowSeconds: 300,
    message: "Too many invitation resend attempts. Please wait a few minutes.",
  });

  const prisma = getPrisma();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(rawToken, "invitation");
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{ id: string; status: string; emailStatus: string | null }>
    >`
      SELECT id, status::text, "emailStatus"::text
      FROM "Invitation"
      WHERE id = ${input.invitationId}::uuid
      FOR UPDATE
    `;

    const current = locked[0];
    if (!current) {
      throw new NotFoundError("Invitation not found");
    }

    if (current.status === "ACCEPTED") {
      throw new ConflictError(
        "This invitation has already been accepted and cannot be resent"
      );
    }

    if (current.status === "REVOKED") {
      throw new BadRequestError(
        "Revoked invitations cannot be resent. Create a new invitation instead."
      );
    }

    if (current.emailStatus === "ACCEPTED_BY_PROVIDER" && !input.forceRotate) {
      throw new ConflictError(
        "Invitation email was already accepted by Resend. Confirm resend to rotate the setup link and send again."
      );
    }

    const next = await tx.invitation.update({
      where: { id: current.id },
      data: {
        tokenHash,
        expiresAt,
        status: "PENDING",
      },
      include: {
        role: true,
        club: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "invitation.resent",
        targetType: "Invitation",
        targetId: next.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          email: next.email,
          previousStatus: current.status,
          previousEmailStatus: current.emailStatus,
          expiresAt: expiresAt.toISOString(),
        },
      },
      tx
    );

    return next;
  });

  recordDevInvitationDelivery({
    invitationId: updated.id,
    email: updated.email,
    roleKey: updated.role.key,
    rawToken,
    acceptPath: `/invite?token=${encodeURIComponent(rawToken)}`,
    expiresAt: updated.expiresAt.toISOString(),
  });

  const emailDelivery = await sendInvitationEmail({
    invitationId: updated.id,
    recipientEmail: updated.email,
    recipientName: updated.inviteeName,
    roleKey: updated.role.key,
    clubName: updated.club?.name ?? null,
    rawToken,
    expiresAt: updated.expiresAt,
    triggeredById: input.actor.id,
    isRetry: true,
  });

  return {
    invitation: {
      id: updated.id,
      email: updated.email,
      inviteeName: updated.inviteeName,
      roleKey: updated.role.key as RoleKey,
      status: updated.status,
      emailStatus: emailDelivery.status,
      emailProviderId: emailDelivery.providerMessageId,
      emailLastError: emailDelivery.errorMessage,
      expiresAt: updated.expiresAt,
    },
    emailDelivery,
    rawToken,
  };
}
