import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  generateOpaqueToken,
  hashPassword,
  hashSecretToken,
  verifyPassword,
} from "@/lib/auth/crypto";
import {
  classifyDatabaseError,
  ForbiddenError,
  normalizeError,
  RateLimitError,
} from "@/lib/errors/app-error";
import {
  getOrCreateRequestId,
  handleApiError,
  okResponse,
  parseJsonBody,
  sanitizeRouteLabel,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  logger,
  maskEmailAddress,
  redactOperationalData,
  redactSensitiveData,
} from "@/lib/logging/logger";

describe("Crypto, error normalization, and log redaction", () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedLogLevel = process.env.LOG_LEVEL;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(process.env, { NODE_ENV: savedNodeEnv });
    if (savedLogLevel === undefined) {
      delete process.env.LOG_LEVEL;
    } else {
      process.env.LOG_LEVEL = savedLogLevel;
    }
  });

  it("hashes and verifies passwords with scrypt", async () => {
    const hash = await hashPassword("Magnificate2026!");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("Magnificate2026!", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword2026!", hash)).toBe(false);
  });

  it("domain-separates secret token hashes across purposes", () => {
    const token = generateOpaqueToken(32);
    expect(token.length).toBeGreaterThanOrEqual(40);
    const sessionHash = hashSecretToken(token, "session");
    const inviteHash = hashSecretToken(token, "invitation");
    expect(sessionHash).not.toBe(inviteHash);
    expect(sessionHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("normalizes Zod, Prisma, and unknown errors safely without leaking internals", () => {
    const zodParsed = z.object({ email: z.string().email() }).safeParse({
      email: "bad",
    });
    if (zodParsed.success) throw new Error("Expected failure");

    const valErr = normalizeError(zodParsed.error);
    expect(valErr.statusCode).toBe(400);
    expect(valErr.code).toBe("VALIDATION_ERROR");
    expect(valErr.errorCategory).toBe("VALIDATION");
    expect(valErr.details?.email).toBeDefined();

    const conflictErr = normalizeError({ code: "P2002" });
    expect(conflictErr.statusCode).toBe(409);
    expect(conflictErr.code).toBe("CONFLICT");
    expect(conflictErr.errorCategory).toBe("DB_UNIQUE_CONFLICT");

    const unknownErr = normalizeError(
      new Error("SELECT * FROM users WHERE password_hash = 'secret'")
    );
    expect(unknownErr.statusCode).toBe(500);
    expect(unknownErr.expose).toBe(false);
    expect(unknownErr.errorCategory).toBe("INTERNAL");
    expect(unknownErr.message).toBe("An unexpected internal error occurred");
    expect(JSON.stringify(unknownErr.cause)).not.toContain("'secret'");

    expect(normalizeError(new ForbiddenError("Denied")).statusCode).toBe(403);
    expect(normalizeError(new RateLimitError(60)).statusCode).toBe(429);
  });

  it("redacts sensitive fields in log payloads while preserving AuditLog email backward compatibility", () => {
    const callerPayload = {
      email: "user@college.edu",
      password: "SuperSecretPassword123",
      rawToken: "abc-123-xyz",
      nested: { cookie: "session=xyz", safe: "ok" },
    };

    const sanitized = redactSensitiveData(callerPayload) as Record<
      string,
      unknown
    >;

    expect(sanitized.email).toBe("user@college.edu");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.rawToken).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).cookie).toBe(
      "[REDACTED]"
    );
    expect((sanitized.nested as Record<string, unknown>).safe).toBe("ok");

    // Caller-owned object must never be mutated
    expect(callerPayload.password).toBe("SuperSecretPassword123");
    expect(callerPayload.nested.cookie).toBe("session=xyz");
  });

  it("recursively scrubs connection URLs, Bearer/JWT tokens, Resend/provider keys, OCI PAR URLs, temp credentials, and HTML across nested objects and arrays", () => {
    const sharedSafeRef = { step: "verify", attemptCount: 2 };
    // Assemble this synthetic value so GitHub secret scanning doesn't mistake
    // the redaction test fixture for a live Stripe webhook signing secret.
    const stripeWebhookSecretFixture = ["whsec", "synthWebhookSecret987654321"].join("_");
    const input = {
      dbPrimary:
        "postgresql://app_user:SyntheticDbPass_9911!@10.0.0.12:5432/magnificate?sslmode=require",
      cacheUrl: "redis://default:SyntheticRedisPass_8822@127.0.0.1:6379/0",
      httpEmbeddedCreds: "https://svc_user:SyntheticHttpPass_7733@files.example.org/export?token=QueryTok_6644",
      headers: [
        "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEyMyJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
        "Basic dXNlcjpTeW50aGV0aWNCYXNpY1Bhc3M=",
      ],
      resendNote: "Failed with key re_synth_prod_key_1234567890abcdef while msg was re_msg_1",
      stripeNote: `Webhook secret ${stripeWebhookSecretFixture}`,
      parUrl:
        "https://objectstorage.ap-mumbai-1.oraclecloud.com/p/KeyMatchedParSecret_111/n/synthns/b/magnificat-media/o/key.jpg",
      uploadTarget:
        "https://objectstorage.ap-mumbai-1.oraclecloud.com/p/SynthParSecretToken_AbCdEf123456/n/synthns/b/magnificat-media/o/quarantine/u1/photo.jpg",
      relativeParLocation:
        "/p/SynthRelativeParToken_998877/n/synthns/b/magnificat-media/o/uploads/banner.webp",
      tempPassword: "TempInitPass_445566!",
      encryptedEnvelope: "v1:aes256gcm:SyntheticCiphertextEnvelope",
      emailHtml: "<html><body><a href='https://example.org/invite?token=RawInviteTok'>Join</a></body></html>",
      inlineMarkup: "<div class=\"card\">Welcome secret snippet</div>",
      safeComparison: "latencyMs < 250 && retryCount > 0",
      safeDisplaySender: "Magnificat <noreply@christuniversity.in>",
      hasApiKey: false,
      firstRef: sharedSafeRef,
      secondRef: sharedSafeRef,
    };

    const out = redactSensitiveData(input) as Record<string, unknown>;
    const serialized = JSON.stringify(out);

    expect(out.dbPrimary).toBe("[REDACTED_DB_URL]");
    expect(out.cacheUrl).toBe("[REDACTED_DB_URL]");
    expect(out.httpEmbeddedCreds).toBe(
      "https://[REDACTED_CREDENTIALS]@files.example.org/export?token=[REDACTED]"
    );
    expect(out.headers).toEqual(["Bearer [REDACTED]", "Basic [REDACTED]"]);
    expect(out.resendNote).toBe(
      "Failed with key [REDACTED_RESEND_KEY] while msg was re_msg_1"
    );
    expect(out.stripeNote).toBe("Webhook secret [REDACTED_API_KEY]");
    expect(out.parUrl).toBe("[REDACTED]");
    expect(out.uploadTarget).toBe("[REDACTED_PAR_URL]");
    expect(out.relativeParLocation).toBe("[REDACTED_PAR_URL]");
    expect(out.tempPassword).toBe("[REDACTED]");
    expect(out.encryptedEnvelope).toBe("[REDACTED]");
    expect(out.emailHtml).toBe("[REDACTED_HTML]");
    expect(out.inlineMarkup).toBe("[REDACTED_HTML]");
    expect(out.safeComparison).toBe("latencyMs < 250 && retryCount > 0");
    expect(out.safeDisplaySender).toBe(
      "Magnificat <noreply@christuniversity.in>"
    );
    expect(out.hasApiKey).toBe(false);
    // Shared non-cyclic references must both resolve normally (not false-positive "[Circular]")
    expect(out.firstRef).toEqual({ step: "verify", attemptCount: 2 });
    expect(out.secondRef).toEqual({ step: "verify", attemptCount: 2 });

    for (const secretFragment of [
      "SyntheticDbPass_9911",
      "SyntheticRedisPass_8822",
      "SyntheticHttpPass_7733",
      "QueryTok_6644",
      "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
      "dXNlcjpTeW50aGV0aWNCYXNpY1Bhc3M=",
      "re_synth_prod_key_1234567890abcdef",
      stripeWebhookSecretFixture,
      "KeyMatchedParSecret_111",
      "SynthParSecretToken_AbCdEf123456",
      "SynthRelativeParToken_998877",
      "TempInitPass_445566",
      "SyntheticCiphertextEnvelope",
      "RawInviteTok",
    ]) {
      expect(serialized).not.toContain(secretFragment);
    }
  });

  it("sanitizes Error instances, nested causes, filesystem paths, and stack traces across dev/test and production", () => {
    const innerCause = Object.assign(
      new Error(
        "connect ECONNREFUSED postgresql://postgres:InnerDbSecret_5511@127.0.0.1:5432/magnificate via /etc/magnificat/env"
      ),
      {
        code: "ECONNREFUSED",
        stack: [
          "Error: connect ECONNREFUSED",
          "    at TCPConnectWrap.afterConnect (C:\\Users\\SyntheticUser\\MAGNIFICATE\\src\\lib\\db\\prisma.ts:42:11)",
          "    at Pool.connect (/home/ubuntu/magnificat/node_modules/pg-pool/index.js:51:9)",
        ].join("\n"),
      }
    );

    const outerError = new Error(
      "Failed on /api/auth/login reading C:\\Users\\SyntheticUser\\MAGNIFICATE\\storage\\uploads\\secret.pdf",
      { cause: innerCause }
    );

    Object.assign(process.env, { NODE_ENV: "test" });
    const devRedacted = redactOperationalData(outerError) as Record<
      string,
      unknown
    >;
    const devJson = JSON.stringify(devRedacted);

    expect(devRedacted.message).toContain("/api/auth/login");
    expect(devJson).not.toContain("SyntheticUser");
    expect(devJson).not.toContain("InnerDbSecret_5511");
    expect(devJson).not.toContain("/etc/magnificat/env");
    expect(devJson).not.toContain("/home/ubuntu");
    expect(typeof devRedacted.stack).toBe("string");
    expect((devRedacted.cause as Record<string, unknown>).code).toBe(
      "ECONNREFUSED"
    );

    // Production strictly omits stack traces from operational logs
    Object.assign(process.env, { NODE_ENV: "production" });
    const prodRedacted = redactOperationalData(outerError) as Record<
      string,
      unknown
    >;
    expect(prodRedacted.stack).toBeUndefined();
    expect(
      (prodRedacted.cause as Record<string, unknown>).stack
    ).toBeUndefined();
  });

  it("handles circular objects, cyclic Error causes, and unusual runtime types without throwing", () => {
    const cyclicObj: Record<string, unknown> = { label: "node" };
    cyclicObj.self = cyclicObj;

    const cyclicArr: unknown[] = ["first"];
    cyclicArr.push(cyclicArr);
    cyclicObj.items = cyclicArr;

    const cyclicErr = new Error("Cyclic error");
    Object.assign(cyclicErr, { cause: cyclicErr });

    const unusual = {
      cyclicObj,
      cyclicErr,
      big: BigInt("9007199254740993"),
      sym: Symbol("audit_tag"),
      fn: function secretCallback() {
        return "hidden";
      },
      validDate: new Date("2026-12-01T00:00:00.000+05:30"),
      invalidDate: new Date("not-a-date"),
      urlObj: new URL(
        "https://example.org/reset?token=UrlObjectSecret_12345"
      ),
      regex: /magnificat/i,
      binary: Buffer.from("raw-secret-binary-bytes"),
      mapVal: new Map<string, unknown>([
        ["apiKey", "re_synth_map_secret_123456789"],
        ["count", 3],
      ]),
      setVal: new Set(["safe", "Bearer SynthSetBearerToken_987654"]),
      nonFinite: Number.NaN,
    };

    const redacted = redactOperationalData(unusual) as Record<string, unknown>;
    const json = JSON.stringify(redacted);

    expect(json).toBeTruthy();
    expect((redacted.cyclicObj as Record<string, unknown>).self).toBe(
      "[Circular]"
    );
    expect((redacted.cyclicErr as Record<string, unknown>).cause).toBe(
      "[Circular]"
    );
    expect(redacted.big).toBe("9007199254740993");
    expect(redacted.fn).toBe("[Function]");
    expect(redacted.binary).toBe("[BinaryData]");
    expect(redacted.invalidDate).toBe("[Invalid Date]");
    expect(redacted.urlObj).toBe("https://example.org/reset?token=[REDACTED]");
    expect((redacted.mapVal as Record<string, unknown>).apiKey).toBe(
      "[REDACTED]"
    );
    expect((redacted.mapVal as Record<string, unknown>).count).toBe(3);
    expect(redacted.setVal).toEqual(["safe", "Bearer [REDACTED]"]);
    expect(json).not.toContain("UrlObjectSecret_12345");
    expect(json).not.toContain("re_synth_map_secret_123456789");
    expect(json).not.toContain("raw-secret-binary-bytes");
  });

  it("masks member/student PII in redactOperationalData() while preserving safe operational fields", () => {
    expect(maskEmailAddress("asha.thomas@christuniversity.in")).toBe(
      "a***@christuniversity.in"
    );

    const operationalPayload = {
      requestId: "req-20261201-abcd1234",
      userId: "cm4abc123opaqueid",
      roles: ["CLUB_MEMBER"],
      statusCode: 200,
      durationMs: 18,
      hasApiKey: true,
      paired: true,
      email: "asha.thomas@christuniversity.in",
      recipientEmail: "Magnificat <rohan.mathew@christuniversity.in>",
      note: "Verification sent to priya.nair@christuniversity.in",
      fullName: "Asha Thomas",
      name: "Asha Thomas",
      phone: "+91-9876543210",
      studentIdentifier: "24MCA0099",
      collegeId: "CHR2026999",
      ipAddress: "203.0.113.42",
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      sessionId: "sess_secret_identifier_999",
    };

    const opRedacted = redactOperationalData(operationalPayload) as Record<
      string,
      unknown
    >;
    const serialized = JSON.stringify(opRedacted);

    // Safe operational telemetry preserved
    expect(opRedacted.requestId).toBe("req-20261201-abcd1234");
    expect(opRedacted.userId).toBe("cm4abc123opaqueid");
    expect(opRedacted.roles).toEqual(["CLUB_MEMBER"]);
    expect(opRedacted.statusCode).toBe(200);
    expect(opRedacted.durationMs).toBe(18);
    expect(opRedacted.hasApiKey).toBe(true);
    expect(opRedacted.paired).toBe(true);

    // PII & session/network identifiers masked or redacted
    expect(opRedacted.email).toBe("a***@christuniversity.in");
    expect(opRedacted.recipientEmail).toBe(
      "Magnificat <r***@christuniversity.in>"
    );
    expect(opRedacted.note).toBe(
      "Verification sent to p***@christuniversity.in"
    );
    expect(opRedacted.fullName).toBe("[REDACTED_PII]");
    expect(opRedacted.name).toBe("[REDACTED_PII]");
    expect(opRedacted.phone).toBe("[REDACTED_PII]");
    expect(opRedacted.studentIdentifier).toBe("[REDACTED_PII]");
    expect(opRedacted.collegeId).toBe("[REDACTED_PII]");
    expect(opRedacted.ipAddress).toBe("[REDACTED_IP]");
    expect(opRedacted.userAgent).toBe("[REDACTED_UA]");
    expect(opRedacted.sessionId).toBe("[REDACTED]");

    expect(serialized).not.toContain("asha.thomas");
    expect(serialized).not.toContain("rohan.mathew");
    expect(serialized).not.toContain("priya.nair");
    expect(serialized).not.toContain("Asha Thomas");
    expect(serialized).not.toContain("9876543210");
    expect(serialized).not.toContain("24MCA0099");
    expect(serialized).not.toContain("203.0.113.42");
    expect(serialized).not.toContain("sess_secret_identifier_999");
  });

  it("classifies known Prisma and PostgreSQL errors accurately and fails closed on unknown errors", () => {
    const cases: Array<{
      label: string;
      err: unknown;
      expectedStatus: number;
      expectedCode: string;
      expectedCategory: string;
      expectedExpose: boolean;
    }> = [
      {
        label: "Prisma P2002 unique violation",
        err: { code: "P2002", meta: { target: ["email"] } },
        expectedStatus: 409,
        expectedCode: "CONFLICT",
        expectedCategory: "DB_UNIQUE_CONFLICT",
        expectedExpose: true,
      },
      {
        label: "Prisma P2025 record not found",
        err: { code: "P2025" },
        expectedStatus: 404,
        expectedCode: "NOT_FOUND",
        expectedCategory: "DB_RECORD_NOT_FOUND",
        expectedExpose: true,
      },
      {
        label: "Prisma P2003 foreign key violation",
        err: { code: "P2003" },
        expectedStatus: 400,
        expectedCode: "BAD_REQUEST",
        expectedCategory: "DB_FOREIGN_KEY_CONSTRAINT",
        expectedExpose: true,
      },
      {
        label: "Prisma P2034 transaction serialization conflict",
        err: { code: "P2034" },
        expectedStatus: 409,
        expectedCode: "CONFLICT",
        expectedCategory: "DB_TX_CONFLICT",
        expectedExpose: true,
      },
      {
        label: "Prisma P2024 pool timeout",
        err: {
          code: "P2024",
          message:
            "Timed out fetching a new connection from the connection pool (postgresql://u:SecretPass@127.0.0.1:5432/db)",
        },
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        expectedCategory: "DB_POOL_EXHAUSTED",
        expectedExpose: false,
      },
      {
        label: "Prisma P1001 unreachable DB",
        err: {
          code: "P1001",
          message: "Can't reach database server at `127.0.0.1:5432`",
        },
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        expectedCategory: "DB_UNAVAILABLE",
        expectedExpose: false,
      },
      {
        label: "PostgreSQL 40P01 deadlock via P2010 raw query",
        err: {
          code: "P2010",
          meta: { code: "40P01", message: "deadlock detected on table TreeWish" },
        },
        expectedStatus: 409,
        expectedCode: "CONFLICT",
        expectedCategory: "DB_TX_CONFLICT",
        expectedExpose: true,
      },
      {
        label: "PostgreSQL 57014 statement_timeout",
        err: Object.assign(
          new Error("canceling statement due to statement timeout"),
          { name: "DatabaseError", code: "57014", severity: "ERROR" }
        ),
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        expectedCategory: "DB_TIMEOUT",
        expectedExpose: false,
      },
      {
        label: "PostgreSQL 53300 too_many_connections",
        err: Object.assign(new Error("sorry, too many clients already"), {
          name: "DatabaseError",
          code: "53300",
          severity: "FATAL",
        }),
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        expectedCategory: "DB_POOL_EXHAUSTED",
        expectedExpose: false,
      },
      {
        label: "PostgreSQL 42P01 undefined_table internal error",
        err: Object.assign(
          new Error('relation "secret_internal_table" does not exist'),
          {
            name: "DatabaseError",
            code: "42P01",
            severity: "ERROR",
            table: "secret_internal_table",
          }
        ),
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        expectedCategory: "DB_INTERNAL",
        expectedExpose: false,
      },
      {
        label: "PrismaClientInitializationError wrapping AggregateError ECONNREFUSED",
        err: Object.assign(
          new Error(
            "Connection failed for postgresql://postgres:DbInitSecret_1122@127.0.0.1:59999/postgres"
          ),
          {
            name: "PrismaClientInitializationError",
            clientVersion: "7.10.1",
            cause: new AggregateError(
              [Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" })],
              "ECONNREFUSED"
            ),
          }
        ),
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        expectedCategory: "DB_UNAVAILABLE",
        expectedExpose: false,
      },
    ];

    for (const tc of cases) {
      const normalized = normalizeError(tc.err);
      expect(normalized.statusCode, tc.label).toBe(tc.expectedStatus);
      expect(normalized.code, tc.label).toBe(tc.expectedCode);
      expect(normalized.errorCategory, tc.label).toBe(tc.expectedCategory);
      expect(normalized.expose, tc.label).toBe(tc.expectedExpose);

      const clientSafeMessage = normalized.expose
        ? normalized.message
        : "An unexpected internal error occurred";
      expect(clientSafeMessage).not.toContain("SecretPass");
      expect(clientSafeMessage).not.toContain("DbInitSecret_1122");
      expect(clientSafeMessage).not.toContain("secret_internal_table");
      expect(clientSafeMessage).not.toContain("TreeWish");
      expect(JSON.stringify(normalized.cause)).not.toContain("SecretPass");
      expect(JSON.stringify(normalized.cause)).not.toContain("DbInitSecret_1122");
    }

    // Non-database errors (e.g. filesystem ENOENT or generic TypeError) must NOT be misclassified as DB errors
    const fsErr = Object.assign(new Error("ENOENT: missing file"), {
      code: "ENOENT",
    });
    expect(classifyDatabaseError(fsErr)).toBeNull();
    const normalizedFs = normalizeError(fsErr);
    expect(normalizedFs.statusCode).toBe(500);
    expect(normalizedFs.code).toBe("INTERNAL_ERROR");
    expect(normalizedFs.errorCategory).toBe("INTERNAL");
    expect(normalizedFs.expose).toBe(false);
  });

  it("emits single-entry structured API telemetry without leaking secrets, PII, headers, query params, or bodies, and preserves response contracts", async () => {
    process.env.LOG_LEVEL = "info";
    const infoLines: string[] = [];
    const warnLines: string[] = [];
    const errorLines: string[] = [];

    vi.spyOn(console, "log").mockImplementation((line: unknown) => {
      infoLines.push(String(line));
    });
    vi.spyOn(console, "warn").mockImplementation((line: unknown) => {
      warnLines.push(String(line));
    });
    vi.spyOn(console, "error").mockImplementation((line: unknown) => {
      errorLines.push(String(line));
    });

    expect(
      sanitizeRouteLabel(
        "GET https://magnificat.example.org/api/invite?token=SecretQueryTok_111#frag"
      )
    ).toBe("GET /api/invite");

    // 1. Successful 201 POST with sensitive headers, query string, request body, and response body
    const postRoute = withApiHandler(
      "POST /api/admin/invitations?token=AccidentalRouteQuerySecret",
      async (req, { requestId }) => {
        const body = (await parseJsonBody(req)) as Record<string, unknown>;
        expect(body.email).toBe("invitee@christuniversity.in");
        return okResponse(
          {
            recipientEmail: "invitee@christuniversity.in",
            rawToken: "ResponseBodyRawTokenSecret_222",
          },
          requestId,
          201
        );
      }
    );

    const okReq = new Request(
      "http://127.0.0.1:3100/api/admin/invitations?token=UrlQueryTokenSecret_333&email=invitee@christuniversity.in",
      {
        method: "POST",
        headers: {
          origin: "http://127.0.0.1:3100",
          host: "127.0.0.1:3100",
          "content-type": "application/json",
          "x-request-id": "req-telemetry-0001",
          cookie: "magnificat_session=CookieSessionSecret_444",
          authorization: "Bearer HeaderBearerSecret_555",
          "x-forwarded-for": "198.51.100.77",
          "user-agent": "SecretTestAgent/1.0",
        },
        body: JSON.stringify({
          email: "invitee@christuniversity.in",
          password: "RequestBodyPasswordSecret_666",
        }),
      }
    );

    const okRes = await postRoute(okReq, {});
    expect(okRes.status).toBe(201);
    expect(okRes.headers.get("x-request-id")).toBe("req-telemetry-0001");
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    const okJson = await okRes.json();
    expect(okJson.ok).toBe(true);
    expect(okJson.requestId).toBe("req-telemetry-0001");

    expect(infoLines).toHaveLength(1);
    expect(warnLines).toHaveLength(0);
    expect(errorLines).toHaveLength(0);

    const parsedInfo = JSON.parse(infoLines[0]!) as {
      level: string;
      message: string;
      context: Record<string, unknown>;
    };
    expect(parsedInfo.level).toBe("info");
    expect(parsedInfo.message).toBe("API request completed");
    expect(parsedInfo.context).toMatchObject({
      requestId: "req-telemetry-0001",
      route: "POST /api/admin/invitations",
      method: "POST",
      statusCode: 201,
    });
    expect(typeof parsedInfo.context.durationMs).toBe("number");

    // 2. Client 429 RateLimitError -> single warn log (no duplicate info/error log) + Retry-After header preserved
    const rateLimitedRoute = withApiHandler("POST /api/auth/login", async () => {
      throw new RateLimitError(45);
    });
    const rlRes = await rateLimitedRoute(
      new Request("http://127.0.0.1:3100/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://127.0.0.1:3100",
          host: "127.0.0.1:3100",
          "content-type": "application/json",
        },
        body: "{}",
      }),
      {}
    );
    expect(rlRes.status).toBe(429);
    expect(rlRes.headers.get("Retry-After")).toBe("45");
    expect(infoLines).toHaveLength(1);
    expect(warnLines).toHaveLength(1);
    expect(errorLines).toHaveLength(0);

    const parsedWarn = JSON.parse(warnLines[0]!) as {
      context: Record<string, unknown>;
    };
    expect(parsedWarn.context).toMatchObject({
      route: "POST /api/auth/login",
      method: "POST",
      statusCode: 429,
      code: "RATE_LIMITED",
      errorCategory: "RATE_LIMIT",
    });

    // 3. Database 500 failure -> single error log with DB_UNAVAILABLE category & opaque client 500 response
    const failingDbRoute = withApiHandler("GET /api/events", async () => {
      throw Object.assign(
        new Error(
          "Can't reach database postgresql://app:DbTelemetrySecret_777@127.0.0.1:5432/magnificate"
        ),
        { code: "P1001" }
      );
    });
    const errRes = await failingDbRoute(
      new Request("http://127.0.0.1:3100/api/events?secret=QuerySecret_888", {
        method: "GET",
        headers: { cookie: "magnificat_session=CookieSecret_999" },
      }),
      {}
    );
    const errText = await errRes.text();
    const errBody = JSON.parse(errText);
    expect(errRes.status).toBe(500);
    expect(errBody).toEqual({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected internal error occurred",
      },
      requestId: expect.any(String),
    });
    expect(errText).not.toContain("DbTelemetrySecret_777");
    expect(infoLines).toHaveLength(1);
    expect(warnLines).toHaveLength(1);
    expect(errorLines).toHaveLength(1);

    const parsedError = JSON.parse(errorLines[0]!) as {
      context: Record<string, unknown>;
    };
    expect(parsedError.context).toMatchObject({
      route: "GET /api/events",
      method: "GET",
      statusCode: 500,
      code: "INTERNAL_ERROR",
      errorCategory: "DB_UNAVAILABLE",
      dbCode: "P1001",
    });

    const allLogsCombined = [...infoLines, ...warnLines, ...errorLines].join(
      "\n"
    );
    for (const forbidden of [
      "AccidentalRouteQuerySecret",
      "ResponseBodyRawTokenSecret_222",
      "UrlQueryTokenSecret_333",
      "CookieSessionSecret_444",
      "HeaderBearerSecret_555",
      "RequestBodyPasswordSecret_666",
      "DbTelemetrySecret_777",
      "QuerySecret_888",
      "CookieSecret_999",
      "invitee@christuniversity.in",
      "198.51.100.77",
      "SecretTestAgent",
    ]) {
      expect(allLogsCombined).not.toContain(forbidden);
    }

    // Verify direct handleApiError backward compatibility & getOrCreateRequestId validation
    expect(
      getOrCreateRequestId(new Headers({ "x-request-id": "valid_req_id_12345" }))
    ).toBe("valid_req_id_12345");
    expect(
      getOrCreateRequestId(new Headers({ "x-request-id": "bad id spaces!" }))
    ).toMatch(/^[0-9a-f-]{36}$/i);
    const directHandled = handleApiError(
      new ForbiddenError("Blocked"),
      "req-direct-1234",
      "DELETE /api/events/1"
    );
    expect(directHandled.status).toBe(403);
  });

  it("keeps logger operational when required runtime env variables are missing", () => {
    const prevDbUrl = process.env.DATABASE_URL;
    const prevSessionSecret = process.env.SESSION_SECRET;
    delete process.env.DATABASE_URL;
    delete process.env.SESSION_SECRET;
    process.env.LOG_LEVEL = "warn";

    const warnLines: string[] = [];
    vi.spyOn(console, "warn").mockImplementation((line: unknown) => {
      warnLines.push(String(line));
    });

    try {
      expect(() =>
        logger.warn("Environment validation failed during boot", {
          databaseUrl: "postgresql://user:BootFailSecret_000@127.0.0.1:5432/db",
        })
      ).not.toThrow();

      expect(warnLines).toHaveLength(1);
      expect(warnLines[0]).not.toContain("BootFailSecret_000");
      expect(warnLines[0]).toContain("[REDACTED]");
    } finally {
      if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
      if (prevSessionSecret !== undefined) {
        process.env.SESSION_SECRET = prevSessionSecret;
      }
    }
  });

  it("D1: keeps internal DB validation/constraint failures as opaque 500s, requires DB evidence for SQLSTATEs, and maps DriverAdapterError kinds", () => {
    // 1. D1.1: Internal SQL/stored-data failures must remain 500 INTERNAL_ERROR (expose: false)
    const internalDbFailures: Array<{
      label: string;
      err: unknown;
      expectedCategory: string;
    }> = [
      {
        label: "PG 22012 division by zero",
        err: { name: "DatabaseError", code: "22012", severity: "ERROR" },
        expectedCategory: "DB_DATA_VALIDATION",
      },
      {
        label: "PG 23502 NOT NULL violation",
        err: { name: "DatabaseError", code: "23502", severity: "ERROR" },
        expectedCategory: "DB_CHECK_OR_NULL_CONSTRAINT",
      },
      {
        label: "PG 23514 CHECK violation",
        err: { name: "DatabaseError", code: "23514", severity: "ERROR" },
        expectedCategory: "DB_CHECK_OR_NULL_CONSTRAINT",
      },
      {
        label: "Prisma P2011 null constraint",
        err: { code: "P2011" },
        expectedCategory: "DB_CHECK_OR_NULL_CONSTRAINT",
      },
      {
        label: "Prisma P2005 stored invalid value",
        err: { code: "P2005" },
        expectedCategory: "DB_DATA_VALIDATION",
      },
      {
        label: "Prisma P2006 invalid value",
        err: { code: "P2006" },
        expectedCategory: "DB_DATA_VALIDATION",
      },
      {
        label: "Prisma P2012 missing required value",
        err: { code: "P2012" },
        expectedCategory: "DB_DATA_VALIDATION",
      },
      {
        label: "Prisma P2019 input error",
        err: { code: "P2019" },
        expectedCategory: "DB_DATA_VALIDATION",
      },
      {
        label: "Prisma P2033 integer overflow",
        err: { code: "P2033" },
        expectedCategory: "DB_DATA_VALIDATION",
      },
      {
        label: "Prisma P2010 wrapping 22012 SQLSTATE",
        err: { code: "P2010", meta: { code: "22012" } },
        expectedCategory: "DB_DATA_VALIDATION",
      },
    ];

    for (const tc of internalDbFailures) {
      const normalized = normalizeError(tc.err);
      expect(normalized.statusCode, tc.label).toBe(500);
      expect(normalized.code, tc.label).toBe("INTERNAL_ERROR");
      expect(normalized.expose, tc.label).toBe(false);
      expect(normalized.errorCategory, tc.label).toBe(tc.expectedCategory);
    }

    // 2. D1.2: Non-database objects with SQLSTATE-like codes must NOT be misclassified
    for (const code of ["23505", "23503", "22001", "40001", "08999"]) {
      const nonDb = { code, message: "Third-party vendor status" };
      expect(classifyDatabaseError(nonDb), `non-DB ${code}`).toBeNull();
      const norm = normalizeError(nonDb);
      expect(norm.statusCode, `non-DB ${code}`).toBe(500);
      expect(norm.errorCategory, `non-DB ${code}`).toBe("INTERNAL");
    }

    // 3. D1.3: Actual `@prisma/adapter-pg` DriverAdapterError `kind` payloads
    const adapterCases: Array<{
      kind: string;
      expectedCategory: string;
      expectedStatus: number;
      expectedCode: string;
    }> = [
      { kind: "DatabaseNotReachable", expectedCategory: "DB_UNAVAILABLE", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "ConnectionClosed", expectedCategory: "DB_UNAVAILABLE", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "DatabaseDoesNotExist", expectedCategory: "DB_UNAVAILABLE", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "DatabaseAccessDenied", expectedCategory: "DB_UNAVAILABLE", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "AuthenticationFailed", expectedCategory: "DB_UNAVAILABLE", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "SocketTimeout", expectedCategory: "DB_TIMEOUT", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "TooManyConnections", expectedCategory: "DB_POOL_EXHAUSTED", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
      { kind: "TransactionWriteConflict", expectedCategory: "DB_TX_CONFLICT", expectedStatus: 409, expectedCode: "CONFLICT" },
      { kind: "UniqueConstraintViolation", expectedCategory: "DB_UNIQUE_CONFLICT", expectedStatus: 409, expectedCode: "CONFLICT" },
      { kind: "ForeignKeyConstraintViolation", expectedCategory: "DB_FOREIGN_KEY_CONSTRAINT", expectedStatus: 400, expectedCode: "BAD_REQUEST" },
      { kind: "UnknownAdapterFailure", expectedCategory: "DB_INTERNAL", expectedStatus: 500, expectedCode: "INTERNAL_ERROR" },
    ];

    for (const ac of adapterCases) {
      const driverErr = Object.assign(new Error(ac.kind), {
        name: "DriverAdapterError",
        cause: { kind: ac.kind },
      });
      const norm = normalizeError(driverErr);
      expect(norm.errorCategory, ac.kind).toBe(ac.expectedCategory);
      expect(norm.statusCode, ac.kind).toBe(ac.expectedStatus);
      expect(norm.code, ac.kind).toBe(ac.expectedCode);
    }

    // Arbitrary object with `kind` but no DriverAdapterError marker must NOT be classified as DB
    expect(
      classifyDatabaseError({ kind: "UniqueConstraintViolation" })
    ).toBeNull();
  });

  it("D2: isolates throwing getters, logger sink failures, and API telemetry failures from business logic", async () => {
    const throwingObj: Record<string, unknown> = { safe: "ok" };
    Object.defineProperty(throwingObj, "explosive", {
      enumerable: true,
      get() {
        throw new Error("GetterBoom");
      },
    });
    const redactedObj = redactOperationalData(throwingObj) as Record<
      string,
      unknown
    >;
    expect(redactedObj.safe).toBe("ok");
    expect(redactedObj.explosive).toBe("[Unreadable]");

    const throwingErr = new Error("Outer");
    Object.defineProperty(throwingErr, "cause", {
      enumerable: true,
      get() {
        throw new Error("CauseBoom");
      },
    });
    const redactedErr = redactOperationalData(throwingErr) as Record<
      string,
      unknown
    >;
    expect(redactedErr.cause).toBe("[Unreadable]");

    // Logging sink failure must not escape `logger.*`
    process.env.LOG_LEVEL = "info";
    vi.spyOn(console, "log").mockImplementation(() => {
      throw new Error("Stdout broken pipe");
    });
    vi.spyOn(console, "warn").mockImplementation(() => {
      throw new Error("Stderr broken pipe");
    });
    vi.spyOn(console, "error").mockImplementation(() => {
      throw new Error("Stderr broken pipe");
    });

    expect(() => logger.info("Should not throw")).not.toThrow();
    expect(() => logger.warn("Should not throw")).not.toThrow();
    expect(() => logger.error("Should not throw")).not.toThrow();

    // Post-handler telemetry failure must NOT replace a committed 201 response with 500
    const postRoute = withApiHandler("POST /api/events", async (_req, { requestId }) => {
      return okResponse({ created: true }, requestId, 201);
    });
    const res = await postRoute(
      new Request("http://127.0.0.1:3100/api/events", {
        method: "POST",
        headers: {
          origin: "http://127.0.0.1:3100",
          host: "127.0.0.1:3100",
          "x-request-id": "req-telemetry-fault-01",
          "content-type": "application/json",
        },
        body: "{}",
      }),
      {}
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("x-request-id")).toBe("req-telemetry-fault-01");
    expect(await res.json()).toEqual({
      ok: true,
      data: { created: true },
      requestId: "req-telemetry-fault-01",
    });

    // Throwing-getter error thrown inside handler still produces clean opaque 500 JSON
    const crashRoute = withApiHandler("GET /api/crash", async () => {
      throw throwingObj;
    });
    const crashRes = await crashRoute(
      new Request("http://127.0.0.1:3100/api/crash"),
      {}
    );
    expect(crashRes.status).toBe(500);
    const crashBody = await crashRes.json();
    expect(crashBody.error.code).toBe("INTERNAL_ERROR");
  });

  it("D3: hardens URL credential edge cases, underscore-prefixed DB URLs, oversized HTML strings, and route-label sanitization", () => {
    const urlEdge = redactSensitiveData({
      endpointSample: "https://user:left@RightSecret@example.com/api",
      underscoreDb: "cfg_postgresql://user:SynthPass_123@127.0.0.1:5432/db",
    }) as Record<string, unknown>;

    expect(urlEdge.endpointSample).toBe(
      "https://[REDACTED_CREDENTIALS]@example.com/api"
    );
    expect(urlEdge.underscoreDb).toBe("cfg_[REDACTED_DB_URL]");
    expect(JSON.stringify(urlEdge)).not.toContain("RightSecret");
    expect(JSON.stringify(urlEdge)).not.toContain("SynthPass_123");

    // Oversized repeated unclosed HTML tags must complete fast and remain bounded
    const oversizedHtml = '<div class="unclosed">'.repeat(3000);
    const t0 = performance.now();
    const boundedOut = redactOperationalData(oversizedHtml) as string;
    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(100);
    expect(boundedOut.length).toBeLessThanOrEqual(2_065);

    // Route-label sanitization strips query/hash across spaces and removes NUL/control chars
    expect(
      sanitizeRouteLabel(
        "GET https://example.org/api/search?token=SynthPart1 SynthPart2Leak"
      )
    ).toBe("GET /api/search");
    const cleanedCtrl = sanitizeRouteLabel("GET /api/test\x00\x1b[31m");
    expect(cleanedCtrl).not.toContain("\x00");
    expect(cleanedCtrl).not.toContain("\x1b");
    expect(cleanedCtrl).toBe("GET /api/test[31m");
  });

  it("F1: keeps classifyDatabaseError, normalizeError, and API error handling fail-safe against throwing getters and hostile Proxies", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const makeThrowingGetterObject = (prop: string) => {
      const obj: Record<string, unknown> = {};
      Object.defineProperty(obj, prop, {
        enumerable: true,
        get() {
          throw new Error(`Boom_${prop}`);
        },
      });
      return obj;
    };

    const throwingErrorCode = new Error("ordinary failure");
    Object.defineProperty(throwingErrorCode, "code", {
      enumerable: true,
      get() {
        throw new Error("Boom_error_code");
      },
    });

    const hostileProxy = new Proxy(
      {},
      {
        get() {
          throw new Error("Boom_proxy_get");
        },
        has() {
          throw new Error("Boom_proxy_has");
        },
        ownKeys() {
          throw new Error("Boom_proxy_ownKeys");
        },
        getPrototypeOf() {
          throw new Error("Boom_proxy_getPrototypeOf");
        },
      }
    );

    const hostileTargets: Array<{ label: string; target: unknown }> = [
      { label: "throwing getter on code", target: makeThrowingGetterObject("code") },
      { label: "throwing getter on cause", target: makeThrowingGetterObject("cause") },
      { label: "throwing getter on meta", target: makeThrowingGetterObject("meta") },
      { label: "throwing getter on name", target: makeThrowingGetterObject("name") },
      { label: "throwing getter on message", target: makeThrowingGetterObject("message") },
      { label: "throwing getter on kind", target: makeThrowingGetterObject("kind") },
      { label: "throwing getter on errors", target: makeThrowingGetterObject("errors") },
      { label: "Error with throwing code getter", target: throwingErrorCode },
      { label: "hostile Proxy", target: hostileProxy },
    ];

    for (const tc of hostileTargets) {
      expect(classifyDatabaseError(tc.target), tc.label).toBeNull();

      const normalized = normalizeError(tc.target);
      expect(normalized.statusCode, tc.label).toBe(500);
      expect(normalized.code, tc.label).toBe("INTERNAL_ERROR");
      expect(normalized.expose, tc.label).toBe(false);
      expect(normalized.errorCategory, tc.label).toBe("INTERNAL");
      expect(normalized.message, tc.label).toBe(
        "An unexpected internal error occurred"
      );

      const directRes = handleApiError(
        tc.target,
        "req-f1-direct-01",
        "GET /api/f1-direct"
      );
      expect(directRes.status, tc.label).toBe(500);
      expect(directRes.headers.get("x-request-id"), tc.label).toBe(
        "req-f1-direct-01"
      );
      expect(directRes.headers.get("cache-control"), tc.label).toBe("no-store");
      expect(await directRes.json(), tc.label).toEqual({
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected internal error occurred",
        },
        requestId: "req-f1-direct-01",
      });

      const handlerRoute = withApiHandler("GET /api/f1-route", async () => {
        throw tc.target;
      });
      const routeRes = await handlerRoute(
        new Request("http://127.0.0.1:3100/api/f1-route", {
          method: "GET",
          headers: { "x-request-id": "req-f1-handler-01" },
        }),
        {}
      );
      expect(routeRes.status, tc.label).toBe(500);
      expect(routeRes.headers.get("x-request-id"), tc.label).toBe(
        "req-f1-handler-01"
      );
      expect(routeRes.headers.get("cache-control"), tc.label).toBe("no-store");
      expect(await routeRes.json(), tc.label).toEqual({
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected internal error occurred",
        },
        requestId: "req-f1-handler-01",
      });
    }
  });
});
