import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { enforceRateLimit } from "@/lib/auth/rate-limit";
import { getPrisma } from "@/lib/db/prisma";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requireClubCommunityAndGalleryAccess,
  requirePermission,
  requireRole,
} from "@/lib/permissions/policy";
import {
  adminReviewCommunityReportSchema,
  createCommunityPostSchema,
  reportCommunityPostSchema,
} from "@/lib/validation/community-schemas";
import { recordAuditLog } from "./audit.service";

export interface MemberCommunityPostDto {
  id: string;
  title: string | null;
  body: string;
  tag: string | null;
  createdAt: string;
  updatedAt: string;
  author: {
    id: string;
    name: string;
  };
  likeCount: number;
  likedByMe: boolean;
  reportedByMe: boolean;
  myReportStatus: "PENDING" | "DISMISSED" | null;
}

export interface AdminModerationReportDto {
  id: string;
  reason: string;
  status: "PENDING" | "DISMISSED";
  resolutionNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  reporter: {
    id: string;
    name: string;
    email: string;
  };
  reviewedBy: {
    id: string;
    name: string;
  } | null;
}

export interface AdminModerationPostDto {
  id: string;
  title: string | null;
  body: string;
  tag: string | null;
  createdAt: string;
  author: {
    id: string;
    name: string;
    email: string;
  };
  likeCount: number;
  pendingReportCount: number;
  totalReportCount: number;
  reports: AdminModerationReportDto[];
}

function assertCommunityModerationAdmin(
  actor: AuthUserContext | null | undefined
): AuthUserContext {
  const authed = requireRole(actor, "ADMIN", "Administrator privileges are required");
  return requirePermission(authed, PERMISSIONS.COMMUNITY_MODERATE);
}

export async function listCommunityPostsForMember(
  actor: AuthUserContext | null | undefined
): Promise<MemberCommunityPostDto[]> {
  const authorized = requireClubCommunityAndGalleryAccess(actor);
  const prisma = getPrisma();

  const rows = await prisma.communityPost.findMany({
    orderBy: [{ createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      title: true,
      body: true,
      tag: true,
      createdAt: true,
      updatedAt: true,
      author: {
        select: { id: true, name: true },
      },
      _count: {
        select: { likes: true },
      },
      likes: {
        where: { userId: authorized.id },
        select: { id: true },
      },
      reports: {
        where: { reporterId: authorized.id },
        select: { id: true, status: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    tag: row.tag,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    author: row.author,
    likeCount: row._count.likes,
    likedByMe: row.likes.length > 0,
    reportedByMe: row.reports.length > 0,
    myReportStatus: row.reports[0]?.status ?? null,
  }));
}

export async function createCommunityPost(input: {
  actor: AuthUserContext | null | undefined;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<MemberCommunityPostDto> {
  const authorized = requireClubCommunityAndGalleryAccess(input.actor);

  await enforceRateLimit({
    key: `community:create:${authorized.id}`,
    maxAttempts: 20,
    windowSeconds: 300,
    message: "Too many community posts submitted recently. Please wait before posting again.",
  });

  const data = createCommunityPostSchema.parse(input.payload);
  const prisma = getPrisma();

  const created = await prisma.$transaction(async (tx) => {
    const post = await tx.communityPost.create({
      data: {
        authorId: authorized.id,
        title: data.title ?? null,
        body: data.body,
        tag: data.tag ?? null,
      },
      select: {
        id: true,
        title: true,
        body: true,
        tag: true,
        createdAt: true,
        updatedAt: true,
        author: { select: { id: true, name: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: authorized.id,
        actorRole: authorized.roles.join(","),
        action: "community.post_created",
        targetType: "CommunityPost",
        targetId: post.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          hasTitle: Boolean(post.title),
          tag: post.tag,
        },
      },
      tx
    );

    return post;
  });

  return {
    id: created.id,
    title: created.title,
    body: created.body,
    tag: created.tag,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
    author: created.author,
    likeCount: 0,
    likedByMe: false,
    reportedByMe: false,
    myReportStatus: null,
  };
}

export async function toggleCommunityPostLike(input: {
  actor: AuthUserContext | null | undefined;
  postId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ postId: string; likedByMe: boolean; likeCount: number }> {
  const authorized = requireClubCommunityAndGalleryAccess(input.actor);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const post = await tx.communityPost.findUnique({
      where: { id: input.postId },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundError("Community post not found");
    }

    const existing = await tx.communityPostLike.findUnique({
      where: {
        postId_userId: {
          postId: post.id,
          userId: authorized.id,
        },
      },
      select: { id: true },
    });

    let likedByMe = false;
    if (existing) {
      await tx.communityPostLike.deleteMany({
        where: { id: existing.id },
      });
      likedByMe = false;
    } else {
      try {
        await tx.communityPostLike.create({
          data: {
            postId: post.id,
            userId: authorized.id,
          },
        });
      } catch (err) {
        if (
          !(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
        ) {
          throw err;
        }
      }
      likedByMe = true;
    }

    const likeCount = await tx.communityPostLike.count({
      where: { postId: post.id },
    });

    await recordAuditLog(
      {
        actorUserId: authorized.id,
        actorRole: authorized.roles.join(","),
        action: likedByMe ? "community.post_liked" : "community.post_unliked",
        targetType: "CommunityPost",
        targetId: post.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { likeCount },
      },
      tx
    );

    return {
      postId: post.id,
      likedByMe,
      likeCount,
    };
  });
}

export async function reportCommunityPost(input: {
  actor: AuthUserContext | null | undefined;
  postId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const authorized = requireClubCommunityAndGalleryAccess(input.actor);

  await enforceRateLimit({
    key: `community:report:${authorized.id}`,
    maxAttempts: 15,
    windowSeconds: 600,
    message: "Too many reports submitted recently. Please wait before submitting another.",
  });

  const data = reportCommunityPostSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const post = await tx.communityPost.findUnique({
      where: { id: input.postId },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundError("Community post not found");
    }

    const existing = await tx.communityPostReport.findUnique({
      where: {
        postId_reporterId: {
          postId: post.id,
          reporterId: authorized.id,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictError(
        "You have already reported this post for administrator review"
      );
    }

    let report: {
      id: string;
      postId: string;
      status: "PENDING" | "DISMISSED";
      createdAt: Date;
    };
    try {
      report = await tx.communityPostReport.create({
        data: {
          postId: post.id,
          reporterId: authorized.id,
          reason: data.reason,
          status: "PENDING",
        },
        select: {
          id: true,
          postId: true,
          status: true,
          createdAt: true,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        throw new ConflictError(
          "You have already reported this post for administrator review"
        );
      }
      throw err;
    }

    await recordAuditLog(
      {
        actorUserId: authorized.id,
        actorRole: authorized.roles.join(","),
        action: "community.post_reported",
        targetType: "CommunityPost",
        targetId: post.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          reportId: report.id,
          reasonLength: data.reason.length,
        },
      },
      tx
    );

    return {
      id: report.id,
      postId: report.postId,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  });
}

export async function listCommunityPostsAdmin(
  actor: AuthUserContext | null | undefined,
  filter: "reported" | "all" = "reported"
): Promise<AdminModerationPostDto[]> {
  assertCommunityModerationAdmin(actor);
  const prisma = getPrisma();

  const rows = await prisma.communityPost.findMany({
    where:
      filter === "all"
        ? {}
        : {
            reports: {
              some: {},
            },
          },
    orderBy: [{ createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      title: true,
      body: true,
      tag: true,
      createdAt: true,
      author: {
        select: { id: true, name: true, email: true },
      },
      _count: {
        select: { likes: true },
      },
      reports: {
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        select: {
          id: true,
          reason: true,
          status: true,
          resolutionNotes: true,
          reviewedAt: true,
          createdAt: true,
          reporter: {
            select: { id: true, name: true, email: true },
          },
          reviewedBy: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  const mapped: AdminModerationPostDto[] = rows.map((row) => {
    const pendingReportCount = row.reports.filter(
      (r) => r.status === "PENDING"
    ).length;

    return {
      id: row.id,
      title: row.title,
      body: row.body,
      tag: row.tag,
      createdAt: row.createdAt.toISOString(),
      author: row.author,
      likeCount: row._count.likes,
      pendingReportCount,
      totalReportCount: row.reports.length,
      reports: row.reports.map((r) => ({
        id: r.id,
        reason: r.reason,
        status: r.status,
        resolutionNotes: r.resolutionNotes,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        reporter: r.reporter,
        reviewedBy: r.reviewedBy,
      })),
    };
  });

  return mapped.sort((a, b) => {
    if (a.pendingReportCount !== b.pendingReportCount) {
      return b.pendingReportCount - a.pendingReportCount;
    }
    if (a.totalReportCount !== b.totalReportCount) {
      return b.totalReportCount - a.totalReportCount;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function reviewCommunityReportAdmin(input: {
  actor: AuthUserContext | null | undefined;
  reportId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const admin = assertCommunityModerationAdmin(input.actor);
  const data = adminReviewCommunityReportSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.communityPostReport.findUnique({
      where: { id: input.reportId },
      select: { id: true, postId: true, status: true },
    });
    if (!existing) {
      throw new NotFoundError("Community report not found");
    }

    const updated = await tx.communityPostReport.update({
      where: { id: existing.id },
      data: {
        status: data.status,
        reviewedById: admin.id,
        reviewedAt: new Date(),
        resolutionNotes: data.resolutionNotes ?? null,
      },
      select: {
        id: true,
        postId: true,
        status: true,
        resolutionNotes: true,
        reviewedAt: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: admin.id,
        actorRole: admin.roles.join(","),
        action: "community.report_dismissed",
        targetType: "CommunityPostReport",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          postId: updated.postId,
          status: updated.status,
          previousStatus: existing.status,
        },
      },
      tx
    );

    return {
      ...updated,
      reviewedAt: updated.reviewedAt ? updated.reviewedAt.toISOString() : null,
    };
  });
}

export async function deleteCommunityPostAdmin(input: {
  actor: AuthUserContext | null | undefined;
  postId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const admin = assertCommunityModerationAdmin(input.actor);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.communityPost.findUnique({
      where: { id: input.postId },
      select: {
        id: true,
        title: true,
        authorId: true,
        _count: {
          select: { reports: true, likes: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundError("Community post not found");
    }

    await tx.communityPost.delete({
      where: { id: existing.id },
    });

    await recordAuditLog(
      {
        actorUserId: admin.id,
        actorRole: admin.roles.join(","),
        action: "community.post_deleted",
        targetType: "CommunityPost",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          authorId: existing.authorId,
          title: existing.title,
          reportCount: existing._count.reports,
          likeCount: existing._count.likes,
        },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}
