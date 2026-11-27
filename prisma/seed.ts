import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/crypto";
import { syncSystemRolesAndPermissions } from "../src/server/services/rbac-bootstrap";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set before running prisma/seed.ts");
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await syncSystemRolesAndPermissions(prisma);

    await prisma.platformSetting.upsert({
      where: { key: "event.festival_dates" },
      create: {
        key: "event.festival_dates",
        category: "general",
        isPublic: true,
        description: "Official Magnificate Christmas 2026 event dates",
        value: { startDate: "2026-12-01", endDate: "2026-12-12" },
      },
      update: {},
    });

    await prisma.platformSetting.upsert({
      where: { key: "registration.public_signup_enabled" },
      create: {
        key: "registration.public_signup_enabled",
        category: "auth",
        isPublic: false,
        description: "Public self-registration is strictly disabled (admin invitation required)",
        value: { enabled: false },
      },
      update: { value: { enabled: false } },
    });

    const existingOrganizingClub = await prisma.club.findFirst({
      where: { isOrganizingClub: true },
      select: { id: true, isActive: true },
    });
    if (existingOrganizingClub) {
      if (!existingOrganizingClub.isActive) {
        await prisma.club.update({
          where: { id: existingOrganizingClub.id },
          data: { isActive: true },
        });
      }
    } else {
      await prisma.club.upsert({
        where: { slug: "magnificate-organizing-club" },
        create: {
          slug: "magnificate-organizing-club",
          name: "Magnificate Organizing Club",
          description:
            "Canonical student organizing committee managing Magnificate Christmas 2026 operations.",
          isActive: true,
          isOrganizingClub: true,
        },
        update: {
          isOrganizingClub: true,
          isActive: true,
        },
      });
    }

    const seedEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const seedName = process.env.SEED_ADMIN_NAME?.trim();
    const seedPassword = process.env.SEED_ADMIN_PASSWORD;

    if (process.env.NODE_ENV === "production" && seedPassword) {
      console.warn(
        "Skipping SEED_ADMIN_* automatic creation in production environment."
      );
      return;
    }

    if (seedEmail && seedPassword) {
      if (seedPassword.length < 10) {
        throw new Error(
          "SEED_ADMIN_PASSWORD must be at least 10 characters when provided."
        );
      }
      const adminRole = await prisma.role.findUniqueOrThrow({
        where: { key: "ADMIN" },
      });

      const passwordHash = await hashPassword(seedPassword);
      const admin = await prisma.user.upsert({
        where: { email: seedEmail },
        create: {
          email: seedEmail,
          name: seedName || "Magnificate Admin",
          passwordHash,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
        },
        update: {
          name: seedName || "Magnificate Admin",
          status: "ACTIVE",
        },
      });

      await prisma.userRole.upsert({
        where: {
          userId_roleId: {
            userId: admin.id,
            roleId: adminRole.id,
          },
        },
        create: {
          userId: admin.id,
          roleId: adminRole.id,
        },
        update: {},
      });

      console.log(`Seeded development admin account for ${seedEmail}`);
    } else {
      console.log(
        "Synced RBAC roles, permissions, and baseline settings (no SEED_ADMIN_* provided)."
      );
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Database seed failed:", err);
  process.exit(1);
});
