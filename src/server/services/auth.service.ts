import "server-only";
import { verifyPassword } from "@/lib/auth/crypto";
import { clearRateLimit, enforceRateLimit } from "@/lib/auth/rate-limit";
import {
  createSessionForUser,
  revokeSessionByToken,
} from "@/lib/auth/session";
import { getPrisma } from "@/lib/db/prisma";
import { getEnv } from "@/lib/env";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors/app-error";
import { logger } from "@/lib/logging/logger";
import type { RoleKey } from "@/lib/permissions/catalog";
import type { AuthUserContext } from "@/lib/permissions/policy";
import { recordAuditLog } from "./audit.service";

// Constant-time dummy scrypt hash (unused credential) to equalize login timing on unknown emails.
const DUMMY_PASSWORD_HASH =
  "scrypt$16384$8$1$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

export interface LoginInput {
  email: string;
  password: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export async function loginWithPassword(input: LoginInput): Promise<{
  user: {
    id: string;
    email: string;
    name: string;
    roles: RoleKey[];
  };
  rawToken: string;
  sessionId: string;
  expiresAt: Date;
}> {
  const prisma = getPrisma();
  const env = getEnv();
  const normalizedEmail = input.email.trim().toLowerCase();
  const ipLabel = input.ipAddress ?? "unknown";
  const ipKey = `login:ip:${ipLabel}`;
  const emailKey = `login:email:${normalizedEmail}`;
  const pairKey = `login:pair:${ipLabel}:${normalizedEmail}`;

  // Global IP bucket uses a higher ceiling and is NOT cleared on single-account success,
  // preventing an attacker with one valid account from resetting IP throttling against others.
  if (input.ipAddress) {
    await enforceRateLimit({
      key: ipKey,
      maxAttempts: env.AUTH_RATE_LIMIT_MAX_ATTEMPTS * 3,
      windowSeconds: env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
      message: "Too many login attempts from this address. Please wait before trying again.",
    });
  }

  await enforceRateLimit({
    key: pairKey,
    maxAttempts: env.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    windowSeconds: env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    message: "Too many login attempts. Please wait before trying again.",
  });

  await enforceRateLimit({
    key: emailKey,
    maxAttempts: env.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    windowSeconds: env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    message: "Too many login attempts for this account. Please wait before trying again.",
  });

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      status: true,
      userRoles: {
        select: {
          role: {
            select: { key: true },
          },
        },
      },
    },
  });

  if (!user || !user.passwordHash) {
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    await recordAuditLog({
      action: "auth.login_failed",
      targetType: "User",
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: { reason: "unknown_or_passwordless_account", email: normalizedEmail },
    });
    throw new UnauthorizedError("Invalid email or password");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    await recordAuditLog({
      actorUserId: user.id,
      action: "auth.login_failed",
      targetType: "User",
      targetId: user.id,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: { reason: "invalid_password" },
    });
    throw new UnauthorizedError("Invalid email or password");
  }

  if (user.status !== "ACTIVE") {
    await recordAuditLog({
      actorUserId: user.id,
      action: "auth.login_blocked",
      targetType: "User",
      targetId: user.id,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: { status: user.status },
    });
    throw new ForbiddenError("Your account is suspended or awaiting activation");
  }

  await clearRateLimit(emailKey);
  await clearRateLimit(pairKey);

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const session = await createSessionForUser(user.id, {
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  const roles = user.userRoles.map((ur) => ur.role.key as RoleKey);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: roles.join(","),
    action: "auth.login_success",
    targetType: "Session",
    targetId: session.sessionId,
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  logger.info("User signed in", {
    requestId: input.requestId,
    userId: user.id,
    roles,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      roles,
    },
    rawToken: session.rawToken,
    sessionId: session.sessionId,
    expiresAt: session.expiresAt,
  };
}

export async function logoutSession(input: {
  rawToken?: string;
  actor?: AuthUserContext | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<boolean> {
  const revoked = await revokeSessionByToken(input.rawToken);
  if (revoked && input.actor) {
    await recordAuditLog({
      actorUserId: input.actor.id,
      actorRole: input.actor.roles.join(","),
      action: "auth.logout",
      targetType: "User",
      targetId: input.actor.id,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }
  return revoked;
}
