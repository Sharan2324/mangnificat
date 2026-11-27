import "server-only";
import { getPrisma } from "@/lib/db/prisma";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { PERMISSIONS, type RoleKey } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  canAccessUserResource,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  adminUpdateUserProfileSchema,
  updateUserPermissionOverrideSchema,
} from "@/lib/validation/admin-schemas";
import {
  updateUserRoleSchema,
  updateUserStatusSchema,
} from "@/lib/validation/schemas";
import { recordAuditLog } from "./audit.service";

export async function listUsers(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.USERS_READ);
  const prisma = getPrisma();

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      email: true,
      name: true,
      studentIdentifier: true,
      department: true,
      yearOfStudy: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      userRoles: {
        select: {
          role: {
            select: { key: true, name: true },
          },
        },
      },
    },
  });

  return users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    studentIdentifier: u.studentIdentifier,
    department: u.department,
    yearOfStudy: u.yearOfStudy,
    status: u.status,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    roles: u.userRoles.map((ur) => ur.role.key as RoleKey),
  }));
}

export async function getUserProfile(
  actor: AuthUserContext,
  targetUserId: string
) {
  if (!canAccessUserResource(actor, targetUserId, PERMISSIONS.USERS_READ)) {
    throw new ForbiddenError("You are not authorized to view this user profile");
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      email: true,
      name: true,
      studentIdentifier: true,
      department: true,
      yearOfStudy: true,
      phone: true,
      status: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
      userRoles: {
        select: {
          role: { select: { key: true, name: true } },
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    studentIdentifier: user.studentIdentifier,
    department: user.department,
    yearOfStudy: user.yearOfStudy,
    phone: user.phone,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    roles: user.userRoles.map((ur) => ur.role.key as RoleKey),
  };
}

export async function updateUserRoles(input: {
  actor: AuthUserContext;
  targetUserId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.ROLES_MANAGE);
  const data = updateUserRoleSchema.parse(input.payload);
  const prisma = getPrisma();

  if (
    input.actor.id === input.targetUserId &&
    !data.roleKeys.includes("ADMIN")
  ) {
    throw new BadRequestError(
      "Administrators cannot remove their own ADMIN role"
    );
  }

  await prisma.$transaction(async (tx) => {
    const targetUser = await tx.user.findUnique({
      where: { id: input.targetUserId },
      include: {
        userRoles: { include: { role: true } },
      },
    });
    if (!targetUser) {
      throw new NotFoundError("Target user not found");
    }

    const hadAdmin = targetUser.userRoles.some((ur) => ur.role.key === "ADMIN");
    if (hadAdmin && !data.roleKeys.includes("ADMIN")) {
      const remainingActiveAdmins = await tx.userRole.count({
        where: {
          userId: { not: targetUser.id },
          role: { key: "ADMIN" },
          user: { status: "ACTIVE" },
        },
      });
      if (remainingActiveAdmins === 0) {
        throw new BadRequestError(
          "Cannot remove ADMIN role from the last active administrator"
        );
      }
    }

    const roles = await tx.role.findMany({
      where: { key: { in: data.roleKeys } },
    });
    if (roles.length !== data.roleKeys.length) {
      throw new NotFoundError("One or more specified roles do not exist");
    }

    await tx.userRole.deleteMany({
      where: { userId: targetUser.id },
    });

    await tx.userRole.createMany({
      data: roles.map((role) => ({
        userId: targetUser.id,
        roleId: role.id,
        assignedById: input.actor.id,
      })),
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "user.roles_updated",
        targetType: "User",
        targetId: targetUser.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { roleKeys: data.roleKeys },
      },
      tx
    );
  });

  return getUserProfile(input.actor, input.targetUserId);
}

export async function updateUserStatus(input: {
  actor: AuthUserContext;
  targetUserId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.USERS_SUSPEND);
  const data = updateUserStatusSchema.parse(input.payload);
  const prisma = getPrisma();

  if (input.actor.id === input.targetUserId && data.status === "SUSPENDED") {
    throw new BadRequestError("You cannot suspend your own account");
  }

  return prisma.$transaction(async (tx) => {
    const targetUser = await tx.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true, status: true },
    });
    if (!targetUser) {
      throw new NotFoundError("Target user not found");
    }

    const updated = await tx.user.update({
      where: { id: targetUser.id },
      data: { status: data.status },
      select: { id: true, email: true, name: true, status: true },
    });

    if (data.status === "SUSPENDED") {
      await tx.session.updateMany({
        where: { userId: targetUser.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action:
          data.status === "SUSPENDED" ? "user.suspended" : "user.reactivated",
        targetType: "User",
        targetId: targetUser.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          previousStatus: targetUser.status,
          newStatus: updated.status,
          reason: data.reason ?? null,
        },
      },
      tx
    );

    return updated;
  });
}

export async function listStudentsForAdmin(
  actor: AuthUserContext,
  search?: string
) {
  requirePermission(actor, PERMISSIONS.USERS_READ);
  const prisma = getPrisma();
  const term = search?.trim();

  const [students, invitations] = await Promise.all([
    prisma.user.findMany({
      where: {
        userRoles: { some: { role: { key: "STUDENT" } } },
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: "insensitive" } },
                { email: { contains: term, mode: "insensitive" } },
                { studentIdentifier: { contains: term, mode: "insensitive" } },
                { department: { contains: term, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 250,
      select: {
        id: true,
        email: true,
        name: true,
        studentIdentifier: true,
        department: true,
        yearOfStudy: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: {
            registrations: true,
            participationRecords: true,
          },
        },
      },
    }),
    prisma.invitation.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        email: true,
        inviteeName: true,
        studentIdentifier: true,
        department: true,
        yearOfStudy: true,
        role: { select: { key: true } },
        status: true,
        emailStatus: true,
        emailProviderId: true,
        emailAttempts: true,
        emailLastError: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    students,
    invitations: invitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      inviteeName: inv.inviteeName,
      studentIdentifier: inv.studentIdentifier,
      department: inv.department,
      yearOfStudy: inv.yearOfStudy,
      roleKey: inv.role.key as RoleKey,
      status: inv.status,
      emailStatus: inv.emailStatus,
      emailProviderId: inv.emailProviderId,
      emailAttempts: inv.emailAttempts,
      emailLastError: inv.emailLastError,
      expiresAt: inv.expiresAt,
      acceptedAt: inv.acceptedAt,
      revokedAt: inv.revokedAt,
      createdAt: inv.createdAt,
    })),
  };
}

export async function adminUpdateUserProfile(input: {
  actor: AuthUserContext;
  targetUserId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.USERS_UPDATE);
  const data = adminUpdateUserProfileSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError("Target user not found");
    }

    const updated = await tx.user.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.studentIdentifier !== undefined
          ? { studentIdentifier: data.studentIdentifier }
          : {}),
        ...(data.department !== undefined ? { department: data.department } : {}),
        ...(data.yearOfStudy !== undefined ? { yearOfStudy: data.yearOfStudy } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        studentIdentifier: true,
        department: true,
        yearOfStudy: true,
        phone: true,
        status: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "user.profile_updated",
        targetType: "User",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { updatedFields: Object.keys(data) },
      },
      tx
    );

    return updated;
  });
}

export async function listRolesAndPermissionsAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.ROLES_MANAGE);
  const prisma = getPrisma();

  const [roles, permissions, users] = await Promise.all([
    prisma.role.findMany({
      orderBy: { key: "asc" },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        isSystem: true,
        rolePermissions: {
          select: {
            permission: {
              select: { id: true, key: true, module: true, description: true },
            },
          },
        },
        _count: { select: { userRoles: true } },
      },
    }),
    prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { key: "asc" }],
      select: { id: true, key: true, module: true, description: true },
    }),
    prisma.user.findMany({
      orderBy: { name: "asc" },
      take: 250,
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        userRoles: {
          select: { role: { select: { key: true, name: true } } },
        },
        userPermissions: {
          select: {
            granted: true,
            permission: { select: { key: true, module: true } },
          },
        },
      },
    }),
  ]);

  return {
    roles: roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      userCount: r._count.userRoles,
      permissions: r.rolePermissions.map((rp) => rp.permission.key),
    })),
    permissions,
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      status: u.status,
      roles: u.userRoles.map((ur) => ur.role.key as RoleKey),
      overrides: u.userPermissions.map((up) => ({
        key: up.permission.key,
        granted: up.granted,
      })),
    })),
  };
}

export async function updateUserPermissionOverride(input: {
  actor: AuthUserContext;
  targetUserId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.PERMISSIONS_ASSIGN);
  const data = updateUserPermissionOverrideSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const [targetUser, permission] = await Promise.all([
      tx.user.findUnique({
        where: { id: input.targetUserId },
        include: { userRoles: { include: { role: true } } },
      }),
      tx.permission.findUnique({
        where: { key: data.permissionKey },
      }),
    ]);

    if (!targetUser) {
      throw new NotFoundError("Target user not found");
    }
    if (!permission) {
      throw new NotFoundError(`Unknown permission key: ${data.permissionKey}`);
    }

    if (
      data.action === "DENY" &&
      targetUser.userRoles.some((ur) => ur.role.key === "ADMIN") &&
      (data.permissionKey === PERMISSIONS.ROLES_MANAGE ||
        data.permissionKey === PERMISSIONS.PERMISSIONS_ASSIGN)
    ) {
      const otherAdmins = await tx.userRole.count({
        where: {
          userId: { not: targetUser.id },
          role: { key: "ADMIN" },
          user: { status: "ACTIVE" },
        },
      });
      if (otherAdmins === 0) {
        throw new BadRequestError(
          "Cannot deny critical RBAC permissions for the last active administrator"
        );
      }
    }

    if (data.action === "RESET") {
      await tx.userPermission.deleteMany({
        where: { userId: targetUser.id, permissionId: permission.id },
      });
    } else {
      await tx.userPermission.upsert({
        where: {
          userId_permissionId: {
            userId: targetUser.id,
            permissionId: permission.id,
          },
        },
        create: {
          userId: targetUser.id,
          permissionId: permission.id,
          granted: data.action === "GRANT",
          assignedById: input.actor.id,
        },
        update: {
          granted: data.action === "GRANT",
          assignedById: input.actor.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "user.permission_override_updated",
        targetType: "User",
        targetId: targetUser.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          permissionKey: permission.key,
          overrideAction: data.action,
        },
      },
      tx
    );

    return {
      userId: targetUser.id,
      permissionKey: permission.key,
      action: data.action,
    };
  });
}
