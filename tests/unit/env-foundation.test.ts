import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNIT_SENTINEL_DATABASE_URL } from "../setup/db-isolation-guard";

const {
  mockGetCurrentAuthContext,
  mockListClubGalleryItems,
  mockListClubMemories,
  mockGetPublicMusicConfig,
  mockRedirect,
} = vi.hoisted(() => ({
  mockGetCurrentAuthContext: vi.fn(),
  mockListClubGalleryItems: vi.fn(),
  mockListClubMemories: vi.fn(),
  mockGetPublicMusicConfig: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentAuthContext: mockGetCurrentAuthContext,
}));

vi.mock("@/server/services/public-site.service", () => ({
  listClubGalleryItems: mockListClubGalleryItems,
  listClubMemories: mockListClubMemories,
  getPublicMusicConfig: mockGetPublicMusicConfig,
}));

import ClubGalleryPage from "@/app/gallery/page";
import {
  buildEnvSignature,
  DEFAULT_NON_PROD_DB_POOL_MAX,
  getEnv,
  isTestEndpointsEnabled,
  isValidIsoTimestampWithOffset,
  isValidPostgresConnectionUri,
  PROVISIONAL_PRODUCTION_DB_POOL_MAX,
  resetEnvCacheForTesting,
  runStartupValidation,
  TRACKED_ENV_KEYS,
} from "@/lib/env";
import { logger } from "@/lib/logging/logger";

const VALID_DEV_SECRET_A =
  "dev-session-secret-alpha-0123456789abcdef0123456789";
const VALID_DEV_SECRET_B =
  "dev-invite-hmac-secret-beta-0123456789abcdef0123456";

function snapshotTrackedEnv(): Record<string, string | undefined> {
  const snap: Record<string, string | undefined> = {};
  for (const key of TRACKED_ENV_KEYS) {
    snap[key] = process.env[key];
  }
  return snap;
}

function restoreTrackedEnv(snap: Record<string, string | undefined>): void {
  for (const key of TRACKED_ENV_KEYS) {
    const val = snap[key];
    if (val === undefined) {
      delete process.env[key];
    } else {
      Object.assign(process.env, { [key]: val });
    }
  }
  resetEnvCacheForTesting();
}

function applyValidBaseEnv(overrides: Record<string, string | undefined> = {}) {
  const base: Record<string, string | undefined> = {
    NODE_ENV: "test",
    DATABASE_URL: UNIT_SENTINEL_DATABASE_URL,
    SHADOW_DATABASE_URL: undefined,
    DB_POOL_MAX: undefined,
    DB_POOL_CONNECT_TIMEOUT_MS: undefined,
    DB_POOL_IDLE_TIMEOUT_MS: undefined,
    DB_POOL_STATEMENT_TIMEOUT_MS: undefined,
    DB_POOL_QUERY_TIMEOUT_MS: undefined,
    DB_HEALTH_TIMEOUT_MS: undefined,
    APP_URL: "http://127.0.0.1:3100",
    TRUST_PROXY: "false",
    SESSION_SECRET: VALID_DEV_SECRET_A,
    INVITATION_HMAC_SECRET: VALID_DEV_SECRET_B,
    SESSION_TTL_HOURS: "168",
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: "5",
    AUTH_RATE_LIMIT_WINDOW_SECONDS: "60",
    MEDIA_STORAGE_PROVIDER: "local",
    LOCAL_UPLOAD_DIR: "storage/test-uploads",
    MEDIA_MAX_FILE_BYTES: "1048576",
    LOG_LEVEL: "error",
    ENABLE_TEST_ENDPOINTS: "true",
    RESEND_API_KEY: undefined,
    EMAIL_FROM: undefined,
    EMAIL_DAILY_QUOTA: "80",
    MAGNIFICATE_OPENING_AT: undefined,
    SEED_ADMIN_PASSWORD: undefined,
    ...overrides,
  };

  for (const key of TRACKED_ENV_KEYS) {
    const val = base[key];
    if (val === undefined) {
      delete process.env[key];
    } else {
      Object.assign(process.env, { [key]: val });
    }
  }
  resetEnvCacheForTesting();
}

describe("Phase 3 T3.2 — Environment Schema, Startup Validation & Gallery Flag Gating", () => {
  let savedEnv: Record<string, string | undefined>;

  beforeEach(() => {
    savedEnv = snapshotTrackedEnv();
    applyValidBaseEnv();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    restoreTrackedEnv(savedEnv);
  });

  it("stays lazy on module import when required runtime variables are absent (build/Edge safe)", async () => {
    delete process.env.DATABASE_URL;
    delete process.env.SESSION_SECRET;
    delete process.env.INVITATION_HMAC_SECRET;
    resetEnvCacheForTesting();

    vi.resetModules();
    await expect(import("@/lib/env")).resolves.toMatchObject({
      getEnv: expect.any(Function),
      runStartupValidation: expect.any(Function),
    });
  });

  it("validates PostgreSQL URIs, provisional DB_POOL_MAX defaults, timeouts, runtime storage adapters, and T3.1 sentinel compatibility", () => {
    expect(isValidPostgresConnectionUri(UNIT_SENTINEL_DATABASE_URL)).toBe(true);
    expect(
      isValidPostgresConnectionUri(
        "postgres://postgres:postgres@127.0.0.1:54321/template1?sslmode=disable"
      )
    ).toBe(true);
    expect(
      isValidPostgresConnectionUri(
        "postgresql:///magnificate?host=/var/run/postgresql"
      )
    ).toBe(true);
    expect(isValidPostgresConnectionUri("mysql://user:pass@localhost:3306/db")).toBe(
      false
    );
    expect(isValidPostgresConnectionUri("postgresql://localhost:5432/")).toBe(
      false
    );
    expect(isValidPostgresConnectionUri("postgresql:///magnificate")).toBe(false);

    const devEnv = getEnv();
    expect(devEnv.DATABASE_URL).toBe(UNIT_SENTINEL_DATABASE_URL);
    expect(devEnv.DB_POOL_MAX).toBe(DEFAULT_NON_PROD_DB_POOL_MAX);
    expect(devEnv.DB_POOL_CONNECT_TIMEOUT_MS).toBe(5_000);
    expect(devEnv.DB_POOL_IDLE_TIMEOUT_MS).toBe(30_000);
    expect(devEnv.DB_POOL_STATEMENT_TIMEOUT_MS).toBe(15_000);
    expect(devEnv.DB_POOL_QUERY_TIMEOUT_MS).toBe(20_000);
    expect(devEnv.DB_HEALTH_TIMEOUT_MS).toBe(2_000);
    expect(devEnv.MEDIA_STORAGE_PROVIDER).toBe("local");
    expect("MAGNIFICATE_FINAL_DAY_AT" in devEnv).toBe(false);
    expect(TRACKED_ENV_KEYS).not.toContain("MAGNIFICATE_FINAL_DAY_AT");

    // Production provisional default DB_POOL_MAX = 15 when blank/unset
    applyValidBaseEnv({
      NODE_ENV: "production",
      DB_POOL_MAX: "",
      APP_URL: "https://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "false",
    });
    expect(getEnv().DB_POOL_MAX).toBe(PROVISIONAL_PRODUCTION_DB_POOL_MAX);
    expect(PROVISIONAL_PRODUCTION_DB_POOL_MAX).toBe(15);

    // Explicit valid override & "oci" runtime storage adapter
    applyValidBaseEnv({
      DB_POOL_MAX: "12",
      MEDIA_STORAGE_PROVIDER: "oci",
      MAGNIFICATE_OPENING_AT: "2026-12-01T09:00:00+05:30",
    });
    const custom = getEnv();
    expect(custom.DB_POOL_MAX).toBe(12);
    expect(custom.MEDIA_STORAGE_PROVIDER).toBe("oci");
    expect(custom.MAGNIFICATE_OPENING_AT).toBe("2026-12-01T09:00:00+05:30");
  });

  it("rejects missing or malformed values without leaking secret credentials in error messages", () => {
    const leakedDbSecret = "UltraSecretDbPass_998877!";
    applyValidBaseEnv({
      DATABASE_URL: `mysql://admin:${leakedDbSecret}@db.internal:3306/magnificate`,
    });

    expect(() => getEnv()).toThrow(/DATABASE_URL/);
    try {
      getEnv();
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).not.toContain(leakedDbSecret);
      expect(msg).not.toContain("mysql://admin");
    }

    const leakedShadowSecret = "ShadowSecretPass_445566!";
    applyValidBaseEnv({
      SHADOW_DATABASE_URL: `http://postgres:${leakedShadowSecret}@127.0.0.1:5432/shadow`,
    });
    try {
      getEnv();
      throw new Error("Expected SHADOW_DATABASE_URL validation failure");
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain("SHADOW_DATABASE_URL");
      expect(msg).not.toContain(leakedShadowSecret);
    }

    const shortSecret = "ShortSecretLeakCandidate_123";
    applyValidBaseEnv({ SESSION_SECRET: shortSecret });
    try {
      getEnv();
      throw new Error("Expected SESSION_SECRET validation failure");
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain("SESSION_SECRET");
      expect(msg).not.toContain(shortSecret);
    }

    // Invalid DB_POOL_MAX values (0, >50, float, non-numeric)
    for (const badPool of ["0", "51", "-3", "4.5", "twenty"]) {
      applyValidBaseEnv({ DB_POOL_MAX: badPool });
      expect(() => getEnv()).toThrow(/DB_POOL_MAX/);
    }

    // Invalid MAGNIFICATE_OPENING_AT (missing offset or Feb 30 rollover)
    expect(isValidIsoTimestampWithOffset("2026-12-01T09:00:00+05:30")).toBe(true);
    expect(isValidIsoTimestampWithOffset("2026-12-01T03:30:00Z")).toBe(true);
    expect(isValidIsoTimestampWithOffset("2026-12-01T09:00:00")).toBe(false);
    expect(isValidIsoTimestampWithOffset("2026-02-30T09:00:00+05:30")).toBe(false);

    applyValidBaseEnv({ MAGNIFICATE_OPENING_AT: "2026-02-30T09:00:00+05:30" });
    expect(() => getEnv()).toThrow(/MAGNIFICATE_OPENING_AT/);
  });

  it("dynamically invalidates cachedEnv across all tracked keys without manual cache resets", () => {
    applyValidBaseEnv({
      MEDIA_STORAGE_PROVIDER: "local",
      DB_POOL_MAX: "4",
    });

    const initial = getEnv();
    expect(initial.MEDIA_STORAGE_PROVIDER).toBe("local");
    expect(initial.DB_POOL_MAX).toBe(4);
    expect(initial.SHADOW_DATABASE_URL).toBeUndefined();
    expect(initial.MAGNIFICATE_OPENING_AT).toBeUndefined();

    // Mutate previously untracked keys WITHOUT calling resetEnvCacheForTesting()
    process.env.MEDIA_STORAGE_PROVIDER = "oci";
    expect(getEnv().MEDIA_STORAGE_PROVIDER).toBe("oci");

    process.env.SHADOW_DATABASE_URL =
      "postgresql://postgres:postgres@127.0.0.1:59997/isolated_shadow?sslmode=disable";
    expect(getEnv().SHADOW_DATABASE_URL).toContain("59997");

    process.env.DB_POOL_MAX = "9";
    expect(getEnv().DB_POOL_MAX).toBe(9);

    process.env.MAGNIFICATE_OPENING_AT = "2026-12-01T10:30:00+05:30";
    expect(getEnv().MAGNIFICATE_OPENING_AT).toBe("2026-12-01T10:30:00+05:30");

    // Verify JSON array signature prevents pipe-delimiter collisions
    const sigA = buildEnvSignature({
      NODE_ENV: "test",
      LOCAL_UPLOAD_DIR: "a|b",
      LOG_LEVEL: undefined,
    });
    const sigB = buildEnvSignature({
      NODE_ENV: "test",
      LOCAL_UPLOAD_DIR: "a",
      LOG_LEVEL: "b|",
    });
    expect(sigA).not.toBe(sigB);
  });

  it("enforces production startup invariants while treating missing Resend config as a non-blocking warning", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => undefined);

    // 1. Placeholder secret rejected in production
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "false",
      SESSION_SECRET: "replace-with-32-plus-char-random-session-secret",
    });
    expect(() => runStartupValidation()).toThrow(/placeholder/i);

    // 2. Identical SESSION_SECRET and INVITATION_HMAC_SECRET rejected in production
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "false",
      SESSION_SECRET: VALID_DEV_SECRET_A,
      INVITATION_HMAC_SECRET: VALID_DEV_SECRET_A,
    });
    expect(() => runStartupValidation()).toThrow(/distinct/i);

    // 3. Non-HTTPS or localhost APP_URL rejected in production startup
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "http://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "false",
    });
    expect(() => runStartupValidation()).toThrow(/APP_URL must use https/i);

    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://localhost:3000",
      ENABLE_TEST_ENDPOINTS: "false",
    });
    expect(() => runStartupValidation()).toThrow(/non-localhost/i);

    // 4. ENABLE_TEST_ENDPOINTS="true" rejected at production startup (and forced false at runtime)
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "true",
    });
    expect(isTestEndpointsEnabled()).toBe(false);
    expect(() => runStartupValidation()).toThrow(/ENABLE_TEST_ENDPOINTS/i);

    // 5. SEED_ADMIN_PASSWORD rejected in production without leaking password value
    const forbiddenSeedPass = "ProdSeedSecretLeak_778899!";
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "false",
      SEED_ADMIN_PASSWORD: forbiddenSeedPass,
    });
    try {
      runStartupValidation();
      throw new Error("Expected SEED_ADMIN_PASSWORD rejection");
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain("SEED_ADMIN_PASSWORD");
      expect(msg).not.toContain(forbiddenSeedPass);
    }

    // 6. Owner decision: Missing Resend credentials MUST NOT fail startup; emits structured warning
    warnSpy.mockClear();
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      TRUST_PROXY: "true",
      ENABLE_TEST_ENDPOINTS: "false",
      RESEND_API_KEY: undefined,
      EMAIL_FROM: undefined,
    });
    const missingResendReport = runStartupValidation();
    expect(missingResendReport.warnings).toHaveLength(1);
    expect(missingResendReport.warnings[0]).toMatch(/RESEND_API_KEY and EMAIL_FROM/i);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Email delivery not fully configured at startup"),
      {
        hasApiKey: false,
        hasFromAddress: false,
        paired: false,
      }
    );

    // 7. Fully configured production environment passes with zero warnings and never logs API key
    warnSpy.mockClear();
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      TRUST_PROXY: "true",
      ENABLE_TEST_ENDPOINTS: "false",
      RESEND_API_KEY: "re_prod_mock_secret_key_abcdef123456",
      EMAIL_FROM: "Magnificat <noreply@christuniversity.in>",
    });
    const cleanProdReport = runStartupValidation();
    expect(cleanProdReport.warnings).toEqual([]);
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it("gates ClubGalleryPage __loadingPreview strictly through isTestEndpointsEnabled() while preserving auth and access rules", async () => {
    mockListClubGalleryItems.mockResolvedValue([]);
    mockListClubMemories.mockResolvedValue([]);
    mockGetPublicMusicConfig.mockResolvedValue({
      configured: false,
      audioUrl: null,
      title: null,
      artist: null,
      caption: null,
    });

    // 1. Unauthenticated visitors still redirect to /login?next=/gallery
    mockGetCurrentAuthContext.mockResolvedValueOnce(null);
    await expect(
      ClubGalleryPage({
        searchParams: Promise.resolve({ __loadingPreview: "1" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?next=/gallery");

    // 2. Non-club STUDENT still receives Access Denied alert
    mockGetCurrentAuthContext.mockResolvedValueOnce({
      sessionId: "sess-student",
      user: {
        id: "user-student",
        email: "student@college.edu",
        name: "Student User",
        status: "ACTIVE",
        roles: ["STUDENT"],
        permissions: new Set(),
        clubMemberships: [],
        eventAssignments: [],
      },
    });
    const deniedElement = await ClubGalleryPage({
      searchParams: Promise.resolve({ __loadingPreview: "1" }),
    });
    expect(JSON.stringify(deniedElement)).toContain("Access denied");
    expect(mockListClubGalleryItems).not.toHaveBeenCalled();

    const authorizedClubAuth = {
      sessionId: "sess-club",
      user: {
        id: "user-club",
        email: "member@college.edu",
        name: "Club Member",
        status: "ACTIVE" as const,
        roles: ["CLUB_MEMBER" as const],
        permissions: new Set<string>(),
        clubMemberships: [
          {
            clubId: "club-cms",
            clubSlug: "christ-music-society",
            clubName: "Christ Music Society",
            clubIsActive: true,
            isOrganizingClub: true,
            memberType: "ORGANIZING_TEAM" as const,
            isActive: true,
            responsibilities: [],
          },
        ],
        eventAssignments: [],
      },
    };

    // 3. When ENABLE_TEST_ENDPOINTS="false", __loadingPreview=1 skips the 2500ms delay
    vi.useFakeTimers();
    applyValidBaseEnv({
      NODE_ENV: "development",
      ENABLE_TEST_ENDPOINTS: "false",
    });
    mockGetCurrentAuthContext.mockResolvedValueOnce(authorizedClubAuth);

    let resolvedWithoutTimerAdvance = false;
    const disabledPreviewPromise = ClubGalleryPage({
      searchParams: Promise.resolve({ __loadingPreview: "1", category: "choir" }),
    }).then((res) => {
      resolvedWithoutTimerAdvance = true;
      return res;
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(resolvedWithoutTimerAdvance).toBe(true);
    await disabledPreviewPromise;
    expect(mockListClubGalleryItems).toHaveBeenCalledWith(
      authorizedClubAuth.user,
      { eventSlug: undefined, category: "choir" }
    );

    // 4. In production, __loadingPreview=1 always skips the 2500ms delay even if ENABLE_TEST_ENDPOINTS="true"
    applyValidBaseEnv({
      NODE_ENV: "production",
      APP_URL: "https://magnificat.christuniversity.in",
      ENABLE_TEST_ENDPOINTS: "true",
    });
    mockGetCurrentAuthContext.mockResolvedValueOnce(authorizedClubAuth);

    let prodResolvedImmediately = false;
    const prodPreviewPromise = ClubGalleryPage({
      searchParams: Promise.resolve({ __loadingPreview: "1" }),
    }).then((res) => {
      prodResolvedImmediately = true;
      return res;
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(prodResolvedImmediately).toBe(true);
    await prodPreviewPromise;

    // 5. When ENABLE_TEST_ENDPOINTS="true" in test/dev, __loadingPreview=1 honors the 2500ms preview delay
    applyValidBaseEnv({
      NODE_ENV: "test",
      ENABLE_TEST_ENDPOINTS: "true",
    });
    mockGetCurrentAuthContext.mockResolvedValueOnce(authorizedClubAuth);

    let previewFinished = false;
    const enabledPreviewPromise = ClubGalleryPage({
      searchParams: Promise.resolve({ __loadingPreview: "1" }),
    }).then((res) => {
      previewFinished = true;
      return res;
    });

    await vi.advanceTimersByTimeAsync(2_400);
    expect(previewFinished).toBe(false);

    await vi.advanceTimersByTimeAsync(150);
    expect(previewFinished).toBe(true);
    await enabledPreviewPromise;
  });

  it("keeps .env.example and .gitignore aligned with Phase 3 T3.2 safety rules", () => {
    const repoRoot = process.cwd();
    const envExample = fs.readFileSync(
      path.join(repoRoot, ".env.example"),
      "utf8"
    );
    const gitignore = fs.readFileSync(
      path.join(repoRoot, ".gitignore"),
      "utf8"
    );

    for (const key of TRACKED_ENV_KEYS) {
      expect(envExample).toContain(`${key}=`);
    }
    expect(envExample).not.toMatch(/^MAGNIFICATE_FINAL_DAY_AT=/m);
    expect(envExample).toContain("Magnificat — Environment Configuration Template");
    expect(envExample).not.toMatch(/\bre_[A-Za-z0-9_]{8,}\b/);

    expect(gitignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env\.\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
    expect(gitignore).toMatch(/^!storage\/uploads\/\.gitkeep$/m);
    expect(gitignore).toMatch(/^storage\/test-uploads\/$/m);
    expect(gitignore).toMatch(/^storage\/test-unit-uploads\/$/m);
  });
});
