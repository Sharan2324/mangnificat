-- Enforce admin-only public gallery & media upload permissions in existing databases
DELETE FROM "RolePermission" rp
USING "Role" r, "Permission" p
WHERE rp."roleId" = r."id"
  AND rp."permissionId" = p."id"
  AND r."key" <> 'ADMIN'
  AND p."key" IN ('media.upload', 'gallery.submit');

DELETE FROM "UserPermission" up
USING "Permission" p
WHERE up."permissionId" = p."id"
  AND p."key" IN ('media.upload', 'gallery.submit')
  AND NOT EXISTS (
    SELECT 1
    FROM "UserRole" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE ur."userId" = up."userId"
      AND r."key" = 'ADMIN'
  );
