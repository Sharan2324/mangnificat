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
  jsonDeleteRequest,
  jsonPatchRequest,
  jsonPostRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { hashPassword } from "@/lib/auth/crypto";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as publicOverviewGet } from "@/app/api/public/overview/route";
import { GET as publicGalleryGet } from "@/app/api/public/gallery/route";
import { GET as galleryGet } from "@/app/api/gallery/route";
import { GET as mediaGet } from "@/app/api/media/[id]/route";
import {
  GET as communityPostsGet,
  POST as communityPostsPost,
} from "@/app/api/community/posts/route";
import { POST as communityLikePost } from "@/app/api/community/posts/[id]/like/route";
import { POST as communityReportPost } from "@/app/api/community/posts/[id]/report/route";
import { GET as adminCommunityPostsGet } from "@/app/api/admin/community/posts/route";
import { DELETE as adminCommunityPostDelete } from "@/app/api/admin/community/posts/[id]/route";
import { PATCH as adminCommunityReportPatch } from "@/app/api/admin/community/reports/[id]/route";
import {
  getPublicEventBySlug,
  listClubGalleryItems,
  listClubMemories,
} from "@/server/services/public-site.service";

async function loginAs(email: string, password: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password,
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Club-Members-Only Community, Gallery Access & Moderation", () => {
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

  it("enforces server-side club-member/admin access across Community, Gallery, and /api/media, plus likes, reporting & admin moderation", async () => {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("CommunityPass2026!");

    const [orgClub, otherClub] = await Promise.all([
      prisma.club.create({
        data: {
          slug: "magnificate-organizing-club",
          name: "Magnificat Organizing Club",
          isOrganizingClub: true,
          isActive: true,
        },
      }),
      prisma.club.create({
        data: {
          slug: "secondary-music-club",
          name: "Secondary Club",
          isOrganizingClub: false,
          isActive: true,
        },
      }),
    ]);

    const [
      adminUser,
      orgMemberA,
      orgMemberB,
      unclubbedMember,
      otherClubMember,
      studentUser,
    ] = await Promise.all([
      prisma.user.create({
        data: {
          email: "comm.admin@college.edu",
          name: "Comm Admin",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: adminRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "comm.member.a@college.edu",
          name: "Club Member A",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "comm.member.b@college.edu",
          name: "Club Member B",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "comm.unclubbed@college.edu",
          name: "Unclubbed Member",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "comm.otherclub@college.edu",
          name: "Other Club Member",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "comm.student@college.edu",
          name: "Student Visitor",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: studentRole.id } },
        },
      }),
    ]);

    await prisma.clubMembership.createMany({
      data: [
        {
          clubId: orgClub.id,
          userId: orgMemberA.id,
          memberType: "ORGANIZING_TEAM",
          isActive: true,
        },
        {
          clubId: orgClub.id,
          userId: orgMemberB.id,
          memberType: "VOLUNTEER",
          isActive: true,
        },
        {
          clubId: otherClub.id,
          userId: otherClubMember.id,
          memberType: "REPRESENTATIVE",
          isActive: true,
        },
      ],
    });

    // Store real local media files via storage provider for /api/media/[id] tests
    const { getMediaStorageProvider } = await import("@/lib/storage");
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    );
    const [storedBanner, storedApprovedGallery, storedPendingGallery] =
      await Promise.all([
        getMediaStorageProvider().save({
          buffer: pngBytes,
          originalFilename: "event-banner.png",
          declaredMimeType: "image/png",
        }),
        getMediaStorageProvider().save({
          buffer: pngBytes,
          originalFilename: "club-gallery.png",
          declaredMimeType: "image/png",
        }),
        getMediaStorageProvider().save({
          buffer: pngBytes,
          originalFilename: "pending-gallery.png",
          declaredMimeType: "image/png",
        }),
      ]);

    const [bannerAsset, approvedGalleryAsset, pendingGalleryAsset] =
      await Promise.all([
        prisma.mediaAsset.create({
          data: {
            storageProvider: "LOCAL",
            storageKey: storedBanner.storageKey,
            originalFilename: "event-banner.png",
            mimeType: "image/png",
            sizeBytes: storedBanner.sizeBytes,
            sha256: storedBanner.sha256,
            uploadedById: adminUser.id,
            isPublic: true,
          },
        }),
        prisma.mediaAsset.create({
          data: {
            storageProvider: "LOCAL",
            storageKey: storedApprovedGallery.storageKey,
            originalFilename: "club-gallery.png",
            mimeType: "image/png",
            sizeBytes: storedApprovedGallery.sizeBytes,
            sha256: storedApprovedGallery.sha256,
            uploadedById: adminUser.id,
            isPublic: true,
          },
        }),
        prisma.mediaAsset.create({
          data: {
            storageProvider: "LOCAL",
            storageKey: storedPendingGallery.storageKey,
            originalFilename: "pending-gallery.png",
            mimeType: "image/png",
            sizeBytes: storedPendingGallery.sizeBytes,
            sha256: storedPendingGallery.sha256,
            uploadedById: adminUser.id,
            isPublic: true,
          },
        }),
      ]);

    const publicEvent = await prisma.event.create({
      data: {
        slug: "advent-night",
        title: "Advent Night",
        description: "Official public festival gala.",
        startsAt: new Date("2026-12-03T18:00:00+05:30"),
        endsAt: new Date("2026-12-03T20:00:00+05:30"),
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        ownerId: adminUser.id,
        clubId: orgClub.id,
        bannerMediaId: bannerAsset.id,
      },
    });

    await prisma.galleryItem.createMany({
      data: [
        {
          title: "Secret Choir Rehearsal Frame",
          mediaAssetId: approvedGalleryAsset.id,
          eventId: publicEvent.id,
          submittedById: adminUser.id,
          moderationStatus: "APPROVED",
          isFeatured: true,
        },
        {
          title: "Unmoderated Draft Frame",
          mediaAssetId: pendingGalleryAsset.id,
          eventId: publicEvent.id,
          submittedById: adminUser.id,
          moderationStatus: "PENDING",
        },
      ],
    });

    await prisma.memoryItem.create({
      data: {
        title: "Member-Only Reflection",
        story: "Campus choir backstage warm-up tradition shared among members.",
        authorId: adminUser.id,
        moderationStatus: "APPROVED",
        isFeatured: true,
      },
    });

    // 1. Authorized Club Member A publishes a post
    const memberAToken = await loginAs(orgMemberA.email, "CommunityPass2026!");
    setMockSessionCookie(memberAToken);
    const createRes = await communityPostsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/community/posts", {
        title: "Acoustic Soundcheck Note",
        tag: "Choir",
        body: "Bring tuned guitars and capo charts 20 minutes early!",
      }),
      {}
    );
    expect(createRes.status).toBe(201);
    const createdPost = (await createRes.json()).data.post;
    expect(createdPost.title).toBe("Acoustic Soundcheck Note");
    expect(createdPost.likeCount).toBe(0);

    // 2. Unauthenticated guest checks: Community & Gallery APIs = 401; direct gallery media = 403; overview = no gallery/memories
    clearMockSessionCookie();
    expect(
      (await communityPostsGet(getRequest("http://127.0.0.1:3100/api/community/posts"), {})).status
    ).toBe(401);
    expect(
      (
        await communityPostsPost(
          jsonPostRequest("http://127.0.0.1:3100/api/community/posts", {
            body: "Guest blocked post attempt",
          }),
          {}
        )
      ).status
    ).toBe(401);
    expect(
      (
        await communityLikePost(
          jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/like`, {}),
          { params: Promise.resolve({ id: createdPost.id }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await communityReportPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/report`, {
            reason: "Guest attempt",
          }),
          { params: Promise.resolve({ id: createdPost.id }) }
        )
      ).status
    ).toBe(401);
    expect(
      (await galleryGet(getRequest("http://127.0.0.1:3100/api/gallery"), {})).status
    ).toBe(401);
    expect(
      (await publicGalleryGet(getRequest("http://127.0.0.1:3100/api/public/gallery"), {})).status
    ).toBe(401);

    // Even with isPublic=true on the MediaAsset row, direct fetch of a gallery image fails for guests!
    const guestGalleryMediaRes = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${approvedGalleryAsset.id}`),
      { params: Promise.resolve({ id: approvedGalleryAsset.id }) }
    );
    expect(guestGalleryMediaRes.status).toBe(403);

    // Dedicated published PUBLIC event banner remains accessible for guests
    const guestBannerRes = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${bannerAsset.id}`),
      { params: Promise.resolve({ id: bannerAsset.id }) }
    );
    expect(guestBannerRes.status).toBe(200);
    expect(guestBannerRes.headers.get("Cache-Control")).toContain("public");

    // Overview and event slug DTO must NOT leak gallery photos or community memories to guests
    const guestOverviewRes = await publicOverviewGet(
      getRequest("http://127.0.0.1:3100/api/public/overview"),
      {}
    );
    expect(guestOverviewRes.status).toBe(200);
    const guestOverviewData = (await guestOverviewRes.json()).data;
    expect(guestOverviewData.featuredGallery).toEqual([]);
    expect(guestOverviewData.featuredMemories).toEqual([]);

    const guestEventDto = await getPublicEventBySlug(null, "advent-night");
    expect(guestEventDto.galleryItems).toEqual([]);

    await expect(listClubGalleryItems(null)).rejects.toThrow();
    await expect(listClubMemories(null)).rejects.toThrow();

    // 3. Unauthorized authenticated users (STUDENT, unclubbed CLUB_MEMBER, secondary-club member) -> all 403
    for (const deniedEmail of [
      studentUser.email,
      unclubbedMember.email,
      otherClubMember.email,
    ]) {
      const tok = await loginAs(deniedEmail, "CommunityPass2026!");
      setMockSessionCookie(tok);

      expect(
        (await communityPostsGet(getRequest("http://127.0.0.1:3100/api/community/posts"), {})).status
      ).toBe(403);
      expect(
        (
          await communityPostsPost(
            jsonPostRequest("http://127.0.0.1:3100/api/community/posts", {
              body: "Unauthorized post",
            }),
            {}
          )
        ).status
      ).toBe(403);
      expect(
        (
          await communityLikePost(
            jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/like`, {}),
            { params: Promise.resolve({ id: createdPost.id }) }
          )
        ).status
      ).toBe(403);
      expect(
        (
          await communityReportPost(
            jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/report`, {
              reason: "Unauthorized report attempt",
            }),
            { params: Promise.resolve({ id: createdPost.id }) }
          )
        ).status
      ).toBe(403);
      expect(
        (await galleryGet(getRequest("http://127.0.0.1:3100/api/gallery"), {})).status
      ).toBe(403);
      expect(
        (await publicGalleryGet(getRequest("http://127.0.0.1:3100/api/public/gallery"), {})).status
      ).toBe(403);
      expect(
        (
          await mediaGet(
            getRequest(`http://127.0.0.1:3100/api/media/${approvedGalleryAsset.id}`),
            { params: Promise.resolve({ id: approvedGalleryAsset.id }) }
          )
        ).status
      ).toBe(403);
    }

    // 4. Authorized Club Member B accesses Gallery, media, likes & reports (and cannot call admin moderation)
    const memberBToken = await loginAs(orgMemberB.email, "CommunityPass2026!");
    setMockSessionCookie(memberBToken);
    const memberBCtx = await getCurrentAuthContext();
    expect(memberBCtx).not.toBeNull();

    const memberGalleryRes = await galleryGet(
      getRequest("http://127.0.0.1:3100/api/gallery"),
      {}
    );
    expect(memberGalleryRes.status).toBe(200);
    const memberGalleryJson = await memberGalleryRes.json();
    expect(memberGalleryJson.data.items.map((i: { title: string }) => i.title)).toEqual([
      "Secret Choir Rehearsal Frame",
    ]);

    const memberApprovedMediaRes = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${approvedGalleryAsset.id}`),
      { params: Promise.resolve({ id: approvedGalleryAsset.id }) }
    );
    expect(memberApprovedMediaRes.status).toBe(200);
    expect(memberApprovedMediaRes.headers.get("Cache-Control")).toBe(
      "private, no-store"
    );

    // Pending gallery asset remains blocked even to club members
    const memberPendingMediaRes = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${pendingGalleryAsset.id}`),
      { params: Promise.resolve({ id: pendingGalleryAsset.id }) }
    );
    expect(memberPendingMediaRes.status).toBe(403);

    // Feed privacy: must not expose author emails or reporter identities
    const feedRes = await communityPostsGet(
      getRequest("http://127.0.0.1:3100/api/community/posts"),
      {}
    );
    expect(feedRes.status).toBe(200);
    const feedText = await feedRes.text();
    expect(feedText).not.toContain(orgMemberA.email);

    // Like toggle on -> 1, off -> 0, on -> 1
    const likeOn = await communityLikePost(
      jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/like`, {}),
      { params: Promise.resolve({ id: createdPost.id }) }
    );
    expect(likeOn.status).toBe(200);
    expect((await likeOn.json()).data).toMatchObject({
      likedByMe: true,
      likeCount: 1,
    });

    const likeOff = await communityLikePost(
      jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/like`, {}),
      { params: Promise.resolve({ id: createdPost.id }) }
    );
    expect((await likeOff.json()).data).toMatchObject({
      likedByMe: false,
      likeCount: 0,
    });

    await communityLikePost(
      jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/like`, {}),
      { params: Promise.resolve({ id: createdPost.id }) }
    );

    // Report inappropriate post + duplicate check
    const repRes = await communityReportPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/report`, {
        reason: "Contains off-topic solicitation in rehearsal channel.",
      }),
      { params: Promise.resolve({ id: createdPost.id }) }
    );
    expect(repRes.status).toBe(201);
    const reportId = (await repRes.json()).data.report.id as string;

    const dupRepRes = await communityReportPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/community/posts/${createdPost.id}/report`, {
        reason: "Second spam attempt.",
      }),
      { params: Promise.resolve({ id: createdPost.id }) }
    );
    expect(dupRepRes.status).toBe(409);

    // Club member cannot invoke admin moderation endpoints
    expect(
      (
        await adminCommunityPostsGet(
          getRequest("http://127.0.0.1:3100/api/admin/community/posts"),
          {}
        )
      ).status
    ).toBe(403);
    expect(
      (
        await adminCommunityPostDelete(
          jsonDeleteRequest(`http://127.0.0.1:3100/api/admin/community/posts/${createdPost.id}`),
          { params: Promise.resolve({ id: createdPost.id }) }
        )
      ).status
    ).toBe(403);

    // 5. Admin retains access to Gallery, Community, direct media, & Moderation queue (dismiss & delete)
    const adminToken = await loginAs(adminUser.email, "CommunityPass2026!");
    setMockSessionCookie(adminToken);

    expect(
      (await galleryGet(getRequest("http://127.0.0.1:3100/api/gallery"), {})).status
    ).toBe(200);
    expect(
      (
        await mediaGet(
          getRequest(`http://127.0.0.1:3100/api/media/${approvedGalleryAsset.id}`),
          { params: Promise.resolve({ id: approvedGalleryAsset.id }) }
        )
      ).status
    ).toBe(200);

    const modQueueRes = await adminCommunityPostsGet(
      getRequest("http://127.0.0.1:3100/api/admin/community/posts?filter=reported"),
      {}
    );
    expect(modQueueRes.status).toBe(200);
    const modPosts = (await modQueueRes.json()).data.posts;
    expect(modPosts).toHaveLength(1);
    expect(modPosts[0].pendingReportCount).toBe(1);
    expect(modPosts[0].reports[0].reason).toContain("off-topic solicitation");
    expect(modPosts[0].reports[0].reporter.email).toBe(orgMemberB.email);

    // Dismiss report
    const dismissRes = await adminCommunityReportPatch(
      jsonPatchRequest(
        `http://127.0.0.1:3100/api/admin/community/reports/${reportId}`,
        { status: "DISMISSED", resolutionNotes: "Checked and approved." }
      ),
      { params: Promise.resolve({ id: reportId }) }
    );
    expect(dismissRes.status).toBe(200);
    expect((await dismissRes.json()).data.report.status).toBe("DISMISSED");

    // Delete post
    const delRes = await adminCommunityPostDelete(
      jsonDeleteRequest(`http://127.0.0.1:3100/api/admin/community/posts/${createdPost.id}`),
      { params: Promise.resolve({ id: createdPost.id }) }
    );
    expect(delRes.status).toBe(200);

    const remaining = await (
      await communityPostsGet(
        getRequest("http://127.0.0.1:3100/api/community/posts"),
        {}
      )
    ).json();
    expect(remaining.data.posts).toHaveLength(0);

    const auditActions = (
      await prisma.auditLog.findMany({ select: { action: true } })
    ).map((a) => a.action);
    expect(auditActions).toEqual(
      expect.arrayContaining([
        "community.post_created",
        "community.post_liked",
        "community.post_reported",
        "community.report_dismissed",
        "community.post_deleted",
      ])
    );
  });
});
