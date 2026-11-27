import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  clearMockSessionCookie,
  extractSessionTokenFromResponse,
  getRequest,
  jsonPostRequest,
  jsonPutRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { hashPassword } from "@/lib/auth/crypto";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as dashboardGet } from "@/app/api/admin/dashboard/route";
import { GET as adminEventsGet } from "@/app/api/admin/events/route";
import {
  GET as scheduleGet,
  POST as schedulePost,
} from "@/app/api/admin/schedule/route";
import { GET as registrationsGet } from "@/app/api/admin/registrations/route";
import { GET as registrationsExportGet } from "@/app/api/admin/registrations/export/route";
import { GET as studentsGet } from "@/app/api/admin/students/route";
import {
  GET as clubsGet,
  POST as clubsPost,
} from "@/app/api/admin/clubs/route";
import { GET as rolesGet } from "@/app/api/admin/roles/route";
import { PUT as permPut } from "@/app/api/admin/users/[id]/permissions/route";
import { GET as participationGet } from "@/app/api/admin/participation/route";
import {
  GET as santaGet,
  POST as santaPost,
} from "@/app/api/admin/secret-santa/route";
import { POST as santaMatchPost } from "@/app/api/admin/secret-santa/[id]/match/route";
import { GET as santaPairsGet } from "@/app/api/admin/secret-santa/[id]/pairs/route";
import { GET as huntGet } from "@/app/api/admin/treasure-hunt/route";
import { GET as galleryGet } from "@/app/api/admin/gallery/route";
import { GET as memoriesGet } from "@/app/api/admin/memories/route";
import { GET as announcementsGet } from "@/app/api/admin/announcements/route";
import { GET as contentGet } from "@/app/api/admin/content/route";
import {
  GET as settingsGet,
  PUT as settingsPut,
} from "@/app/api/admin/settings/route";
import { GET as mediaGet } from "@/app/api/admin/media/route";

const DUMMY_UUID = "00000000-0000-4000-8000-000000000001";

async function seedActors() {
  const prisma = await startIsolatedTestDatabase();
  const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
  const pw = await hashPassword("SecPhase2Pass!");

  const clubMember = await prisma.user.create({
    data: { email: "club.sec2@college.edu", name: "Club", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: clubMember.id, roleId: clubRole.id } });

  const student = await prisma.user.create({
    data: { email: "student.sec2@college.edu", name: "Student", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: student.id, roleId: studentRole.id } });

  return { clubMember, student };
}

async function login(email: string) {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "SecPhase2Pass!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 2 Admin Authorization & Privacy Boundaries", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  });

  beforeEach(async () => {
    clearMockSessionCookie();
    await resetIsolatedTestDatabase();
  });

  afterAll(async () => {
    await stopIsolatedTestDatabase();
  });

  it("rejects unauthenticated visitors (401) and non-admin roles (403) across every Phase 2 admin endpoint", async () => {
    const { student } = await seedActors();
    const clubToken = await login("club.sec2@college.edu");
    const studentToken = await login("student.sec2@college.edu");

    const adminChecks: Array<() => Promise<Response>> = [
      () => dashboardGet(getRequest("http://127.0.0.1:3100/api/admin/dashboard"), {}),
      () => adminEventsGet(getRequest("http://127.0.0.1:3100/api/admin/events"), {}),
      () => scheduleGet(getRequest("http://127.0.0.1:3100/api/admin/schedule"), {}),
      () =>
        schedulePost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {}),
          {}
        ),
      () =>
        registrationsGet(
          getRequest("http://127.0.0.1:3100/api/admin/registrations"),
          {}
        ),
      () =>
        registrationsExportGet(
          getRequest("http://127.0.0.1:3100/api/admin/registrations/export"),
          {}
        ),
      () => studentsGet(getRequest("http://127.0.0.1:3100/api/admin/students"), {}),
      () => clubsGet(getRequest("http://127.0.0.1:3100/api/admin/clubs"), {}),
      () =>
        clubsPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {}),
          {}
        ),
      () => rolesGet(getRequest("http://127.0.0.1:3100/api/admin/roles"), {}),
      () =>
        permPut(
          jsonPutRequest(
            `http://127.0.0.1:3100/api/admin/users/${student.id}/permissions`,
            { permissionKey: "audit.read", action: "GRANT" }
          ),
          { params: Promise.resolve({ id: student.id }) }
        ),
      () =>
        participationGet(
          getRequest("http://127.0.0.1:3100/api/admin/participation"),
          {}
        ),
      () => santaGet(getRequest("http://127.0.0.1:3100/api/admin/secret-santa"), {}),
      () =>
        santaPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {}),
          {}
        ),
      () =>
        santaMatchPost(
          jsonPostRequest(
            `http://127.0.0.1:3100/api/admin/secret-santa/${DUMMY_UUID}/match`,
            {}
          ),
          { params: Promise.resolve({ id: DUMMY_UUID }) }
        ),
      () =>
        santaPairsGet(
          getRequest(
            `http://127.0.0.1:3100/api/admin/secret-santa/${DUMMY_UUID}/pairs`
          ),
          { params: Promise.resolve({ id: DUMMY_UUID }) }
        ),
      () => huntGet(getRequest("http://127.0.0.1:3100/api/admin/treasure-hunt"), {}),
      () => galleryGet(getRequest("http://127.0.0.1:3100/api/admin/gallery"), {}),
      () => memoriesGet(getRequest("http://127.0.0.1:3100/api/admin/memories"), {}),
      () =>
        announcementsGet(
          getRequest("http://127.0.0.1:3100/api/admin/announcements"),
          {}
        ),
      () => contentGet(getRequest("http://127.0.0.1:3100/api/admin/content"), {}),
      () => settingsGet(getRequest("http://127.0.0.1:3100/api/admin/settings"), {}),
      () =>
        settingsPut(
          jsonPutRequest("http://127.0.0.1:3100/api/admin/settings", {}),
          {}
        ),
      () => mediaGet(getRequest("http://127.0.0.1:3100/api/admin/media"), {}),
    ];

    clearMockSessionCookie();
    for (const invoke of adminChecks) {
      const res = await invoke();
      expect(res.status).toBe(401);
    }

    setMockSessionCookie(studentToken);
    for (const invoke of adminChecks) {
      const res = await invoke();
      expect(res.status).toBe(403);
    }

    setMockSessionCookie(clubToken);
    for (const invoke of adminChecks) {
      const res = await invoke();
      expect(res.status).toBe(403);
    }
  });
});
