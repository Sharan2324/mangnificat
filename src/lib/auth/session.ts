import "server-only";
import * as React from "react";
import { getPrisma } from "@/lib/db/prisma";
import { getEnv } from "@/lib/env";
import { UnauthorizedError } from "@/lib/errors/app-error";
import type { RoleKey } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  resolveEffectivePermissions,
} from "@/lib/permissions/policy";
import { getSessionCookieFromHeaders } from "./cookies";
import { generateOpaqueToken, hashSecretToken } from "./crypto";

export interface AuthenticatedRequestState {
  sessionId: string;
  user: AuthUserContext;
}

export async function createSessionForUser(
  userId: string,
  meta?: { ipAddress?: string | null; userAgent?: string | null }
): Promise<{ rawToken: string; sessionId: string; expiresAt: Date }> {
  const prisma = getPrisma();
  const env = getEnv();

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(rawToken, "session");
  const expiresAt = new Date(
    Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000
  );

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent?.slice(0, 512) ?? null,
    },
  });

  return {
    rawToken,
    sessionId: session.id,
    expiresAt: session.expiresAt,
  };
}

export async function getAuthContextFromToken(
  rawToken: string | undefined
): Promise<AuthenticatedRequestState | null> {
  if (!rawToken || rawToken.length < 16) {
    return null;
  }

  const prisma = getPrisma();
  const tokenHash = hashSecretToken(rawToken, "session");
  const now = new Date();

  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          userRoles: {
            select: {
              role: {
                select: {
                  key: true,
                  rolePermissions: {
                    select: {
                      permission: {
                        select: { key: true },
                      },
                    },
                  },
                },
              },
            },
          },
          userPermissions: {
            select: {
              granted: true,
              permission: {
                select: { key: true },
              },
            },
          },
          clubMemberships: {
            where: { isActive: true },
            select: {
              clubId: true,
              memberType: true,
              title: true,
              isActive: true,
              club: {
                select: {
                  slug: true,
                  name: true,
                  isActive: true,
                  isOrganizingClub: true,
                },
              },
              responsibilities: {
                select: { code: true },
              },
            },
          },
          eventAssignments: {
            where: { isActive: true },
            select: {
              eventId: true,
              responsibility: true,
              canManageEvent: true,
              canManageRegistrations: true,
              canTrackParticipation: true,
              isActive: true,
            },
          },
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  if (session.revokedAt || session.expiresAt <= now) {
    return null;
  }

  if (session.user.status !== "ACTIVE") {
    return null;
  }

  const roles: RoleKey[] = session.user.userRoles.map(
    (ur) => ur.role.key as RoleKey
  );
  const rolePermissions = session.user.userRoles.flatMap((ur) =>
    ur.role.rolePermissions.map((rp) => rp.permission.key)
  );
  const userOverrides = session.user.userPermissions.map((up) => ({
    permissionKey: up.permission.key,
    granted: up.granted,
  }));

  const permissions = resolveEffectivePermissions({
    rolePermissions,
    userOverrides,
  });

  const userContext: AuthUserContext = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    status: session.user.status,
    roles,
    permissions,
    clubMemberships: session.user.clubMemberships.map((cm) => ({
      clubId: cm.clubId,
      clubSlug: cm.club.slug,
      clubName: cm.club.name,
      clubIsActive: cm.club.isActive,
      isOrganizingClub: cm.club.isOrganizingClub,
      memberType: cm.memberType,
      title: cm.title,
      isActive: cm.isActive,
      responsibilities: cm.responsibilities.map((r) => r.code),
    })),
    eventAssignments: session.user.eventAssignments.map((ea) => ({
      eventId: ea.eventId,
      responsibility: ea.responsibility,
      canManageEvent: ea.canManageEvent,
      canManageRegistrations: ea.canManageRegistrations,
      canTrackParticipation: ea.canTrackParticipation,
      isActive: ea.isActive,
    })),
  };

  return {
    sessionId: session.id,
    user: userContext,
  };
}

async function loadCurrentAuthContext(): Promise<AuthenticatedRequestState | null> {
  const token = await getSessionCookieFromHeaders();
  return getAuthContextFromToken(token);
}

const getCachedCurrentAuthContext =
  typeof (React as { cache?: unknown }).cache === "function"
    ? (React as { cache: <T extends () => Promise<AuthenticatedRequestState | null>>(fn: T) => T }).cache(
        loadCurrentAuthContext
      )
    : loadCurrentAuthContext;

export async function getCurrentAuthContext(): Promise<AuthenticatedRequestState | null> {
  return getCachedCurrentAuthContext();
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedRequestState> {
  const context = await getCurrentAuthContext();
  if (!context) {
    throw new UnauthorizedError("You must be signed in to access this resource");
  }
  return context;
}

export async function revokeSessionByToken(
  rawToken: string | undefined
): Promise<boolean> {
  if (!rawToken) return false;
  const prisma = getPrisma();
  const tokenHash = hashSecretToken(rawToken, "session");
  const result = await prisma.session.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
  return result.count > 0;
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
  const prisma = getPrisma();
  const result = await prisma.session.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
  return result.count;
}

export async function cleanupExpiredAuthState(): Promise<{
  deletedSessions: number;
  deletedRateLimits: number;
  deletedResetTokens: number;
}> {
  const prisma = getPrisma();
  const now = new Date();
  const revokedCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [sessions, rateLimits, resetTokens] = await prisma.$transaction([
    prisma.session.deleteMany({
      where: {
        OR: [{ expiresAt: { lte: now } }, { revokedAt: { lte: revokedCutoff } }],
      },
    }),
    prisma.rateLimitEntry.deleteMany({
      where: { resetAt: { lte: now } },
    }),
    prisma.passwordResetToken.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
  ]);

  return {
    deletedSessions: sessions.count,
    deletedRateLimits: rateLimits.count,
    deletedResetTokens: resetTokens.count,
  };
}
