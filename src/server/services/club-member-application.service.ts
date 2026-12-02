import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/auth/crypto";
import { enforceRateLimit } from "@/lib/auth/rate-limit";
import { getPrisma } from "@/lib/db/prisma";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors/app-error";
import { hasRole, type AuthUserContext } from "@/lib/permissions/policy";
import {
  clubMemberApplicationSchema,
  reviewClubMemberApplicationSchema,
} from "@/lib/validation/schemas";
import { recordAuditLog } from "./audit.service";

export async function submitClubMemberApplication(input: {
  payload: unknown;
  ipAddress?: string | null;
  requestId?: string | null;
  userAgent?: string | null;
}) {
  const data = clubMemberApplicationSchema.parse(input.payload);
  const keyPart = input.ipAddress ?? "unknown";
  await enforceRateLimit({
    key: `club-application:ip:${keyPart}`,
    maxAttempts: 150,
    windowSeconds: 60 * 60,
    message: "Too many applications from this address. Please try again later.",
  });
  await enforceRateLimit({
    key: `club-application:email:${data.email}`,
    maxAttempts: 3,
    windowSeconds: 60 * 60 * 24,
    message: "An application was recently submitted for this email address.",
  });

  const passwordHash = await hashPassword(data.password);
  const prisma = getPrisma();
  try {
    await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    const existingInvitation = await tx.invitation.findFirst({
      where: { email: data.email, status: "PENDING", expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (existingUser || existingInvitation) return;

    const existingApplication = await tx.clubMemberApplication.findUnique({
      where: { email: data.email },
      select: { status: true },
    });
    if (existingApplication?.status === "PENDING") return;
    if (existingApplication) {
      await tx.clubMemberApplication.update({
        where: { email: data.email },
        data: {
          name: data.name,
          passwordHash,
          status: "PENDING",
          submittedAt: new Date(),
          reviewedAt: null,
          reviewedById: null,
        },
      });
    } else {
      await tx.clubMemberApplication.create({
        data: { email: data.email, name: data.name, passwordHash },
      });
    }
    await recordAuditLog(
      {
        action: "club_member.application_submitted",
        targetType: "ClubMemberApplication",
        metadata: { email: data.email },
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
      tx
    );
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return;
    }
    throw error;
  }
}

export async function listClubMemberApplications(actor: AuthUserContext) {
  if (!hasRole(actor, "ADMIN")) throw new ForbiddenError("Administrator access required");
  const applications = await getPrisma().clubMemberApplication.findMany({
    where: { status: "PENDING" },
    orderBy: { submittedAt: "asc" },
    select: { id: true, name: true, email: true, submittedAt: true },
  });
  return applications;
}

export async function reviewClubMemberApplication(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  if (!hasRole(input.actor, "ADMIN")) throw new ForbiddenError("Administrator access required");
  const data = reviewClubMemberApplicationSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const application = await tx.clubMemberApplication.findUnique({
      where: { id: data.applicationId },
    });
    if (!application) throw new NotFoundError("Application not found");
    if (application.status !== "PENDING") {
      throw new ConflictError("This application has already been reviewed");
    }

    if (data.decision === "APPROVE") {
      if (!application.passwordHash) {
        throw new ConflictError("Application credentials are no longer available");
      }
      const existingUser = await tx.user.findUnique({
        where: { email: application.email },
        select: { id: true },
      });
      if (existingUser) throw new ConflictError("An account already exists for this email");

      const role = await tx.role.findUnique({ where: { key: "CLUB_MEMBER" } });
      if (!role) throw new NotFoundError("Club Member role is not configured");
      const club = await tx.club.findFirst({
        where: { isOrganizingClub: true, isActive: true },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (!club) throw new NotFoundError("The active organizing club is not configured");

      const claimed = await tx.clubMemberApplication.updateMany({
        where: { id: application.id, status: "PENDING" },
        data: {
          status: "APPROVED",
          passwordHash: null,
          reviewedAt: new Date(),
          reviewedById: input.actor.id,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictError("This application has already been reviewed");
      }

      const user = await tx.user.create({
        data: {
          email: application.email,
          name: application.name,
          passwordHash: application.passwordHash,
          status: "ACTIVE",
          userRoles: { create: { roleId: role.id, assignedById: input.actor.id } },
          clubMemberships: {
            create: {
              clubId: club.id,
              memberType: "VOLUNTEER",
              assignedById: input.actor.id,
            },
          },
        },
        select: { id: true },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "club_member.application_approved",
          targetType: "User",
          targetId: user.id,
          metadata: { applicationId: application.id, email: application.email },
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
        },
        tx
      );
      return { status: "APPROVED" as const };
    }

    const rejected = await tx.clubMemberApplication.updateMany({
      where: { id: application.id, status: "PENDING" },
      data: {
        status: "REJECTED",
        passwordHash: null,
        reviewedAt: new Date(),
        reviewedById: input.actor.id,
      },
    });
    if (rejected.count !== 1) {
      throw new ConflictError("This application has already been reviewed");
    }
    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club_member.application_rejected",
        targetType: "ClubMemberApplication",
        targetId: application.id,
        metadata: { email: application.email },
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
      tx
    );
    return { status: "REJECTED" as const };
  });
}
