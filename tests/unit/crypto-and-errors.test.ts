import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  generateOpaqueToken,
  hashPassword,
  hashSecretToken,
  verifyPassword,
} from "@/lib/auth/crypto";
import {
  ForbiddenError,
  normalizeError,
  RateLimitError,
} from "@/lib/errors/app-error";
import { redactSensitiveData } from "@/lib/logging/logger";

describe("Crypto, error normalization, and log redaction", () => {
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
    expect(valErr.details?.email).toBeDefined();

    const conflictErr = normalizeError({ code: "P2002" });
    expect(conflictErr.statusCode).toBe(409);
    expect(conflictErr.code).toBe("CONFLICT");

    const unknownErr = normalizeError(
      new Error("SELECT * FROM users WHERE password_hash = 'secret'")
    );
    expect(unknownErr.statusCode).toBe(500);
    expect(unknownErr.expose).toBe(false);
    expect(unknownErr.message).toBe("An unexpected internal error occurred");

    expect(normalizeError(new ForbiddenError("Denied")).statusCode).toBe(403);
    expect(normalizeError(new RateLimitError(60)).statusCode).toBe(429);
  });

  it("redacts sensitive fields in log payloads", () => {
    const sanitized = redactSensitiveData({
      email: "user@college.edu",
      password: "SuperSecretPassword123",
      rawToken: "abc-123-xyz",
      nested: { cookie: "session=xyz", safe: "ok" },
    }) as Record<string, unknown>;

    expect(sanitized.email).toBe("user@college.edu");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.rawToken).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).cookie).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).safe).toBe("ok");
  });
});
