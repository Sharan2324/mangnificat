import type { PrismaClient } from "@/generated/prisma/client";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_DEFINITIONS,
  ROLE_DEFINITIONS,
} from "@/lib/permissions/catalog";

export async function syncSystemRolesAndPermissions(
  prisma: PrismaClient
): Promise<void> {
  for (const perm of PERMISSION_DEFINITIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      create: {
        key: perm.key,
        module: perm.module,
        description: perm.description,
      },
      update: {
        module: perm.module,
        description: perm.description,
      },
    });
  }

  for (const role of ROLE_DEFINITIONS) {
    await prisma.role.upsert({
      where: { key: role.key },
      create: {
        key: role.key,
        name: role.name,
        description: role.description,
        isSystem: true,
      },
      update: {
        name: role.name,
        description: role.description,
        isSystem: true,
      },
    });
  }

  const allRoles = await prisma.role.findMany();
  const allPermissions = await prisma.permission.findMany();
  const roleByKey = new Map(allRoles.map((r) => [r.key, r]));
  const permByKey = new Map(allPermissions.map((p) => [p.key, p]));

  for (const [roleKey, permissionKeys] of Object.entries(
    DEFAULT_ROLE_PERMISSIONS
  )) {
    const role = roleByKey.get(roleKey as keyof typeof DEFAULT_ROLE_PERMISSIONS);
    if (!role) continue;

    const allowedPermissionIds = permissionKeys
      .map((permKey) => permByKey.get(permKey)?.id)
      .filter((id): id is string => Boolean(id));

    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        permissionId: { notIn: allowedPermissionIds },
      },
    });

    for (const permKey of permissionKeys) {
      const perm = permByKey.get(permKey);
      if (!perm) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: perm.id,
          },
        },
        create: {
          roleId: role.id,
          permissionId: perm.id,
        },
        update: {},
      });
    }
  }
}
