import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { BadRequestError } from "@/lib/errors/app-error";
import {
  assertSafeStorageKey,
  LocalMediaStorageProvider,
  sanitizeOriginalFilename,
} from "@/lib/storage";

const TEST_UPLOAD_DIR = path.join("storage", "test-unit-uploads");

const PNG_MAGIC = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("LocalMediaStorageProvider", () => {
  const provider = new LocalMediaStorageProvider({
    rootDir: TEST_UPLOAD_DIR,
    maxBytes: 1024,
  });

  afterAll(async () => {
    await fs.rm(path.resolve(process.cwd(), TEST_UPLOAD_DIR), {
      recursive: true,
      force: true,
    });
  });

  it("saves valid PNG bytes with unpredictable key and reads them back", async () => {
    const saved = await provider.save({
      buffer: PNG_MAGIC,
      originalFilename: "../my holiday photo!.png",
      declaredMimeType: "image/png",
    });

    expect(saved.mimeType).toBe("image/png");
    expect(saved.storageKey).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]+\.png$/);
    expect(saved.originalFilename).toBe("my-holiday-photo-.png");

    const content = await provider.read(saved.storageKey);
    expect(content.equals(PNG_MAGIC)).toBe(true);

    await provider.delete(saved.storageKey);
  });

  it("rejects executable or spoofed script content disguised as an image", async () => {
    await expect(
      provider.save({
        buffer: Buffer.from("<script>alert('xss')</script>", "utf8"),
        originalFilename: "evil.png",
        declaredMimeType: "image/png",
      })
    ).rejects.toThrow(BadRequestError);

    await expect(
      provider.save({
        buffer: Buffer.from("MZ\x90\x00executable", "binary"),
        originalFilename: "payload.jpg",
      })
    ).rejects.toThrow(BadRequestError);
  });

  it("rejects MIME mismatch, empty files, and oversized files", async () => {
    await expect(
      provider.save({
        buffer: Buffer.alloc(0),
        originalFilename: "empty.png",
      })
    ).rejects.toThrow(BadRequestError);

    await expect(
      provider.save({
        buffer: PNG_MAGIC,
        originalFilename: "mismatch.jpg",
        declaredMimeType: "image/jpeg",
      })
    ).rejects.toThrow(BadRequestError);

    const tooLarge = Buffer.concat([PNG_MAGIC, Buffer.alloc(2048)]);
    await expect(
      provider.save({
        buffer: tooLarge,
        originalFilename: "huge.png",
      })
    ).rejects.toThrow(BadRequestError);
  });

  it("blocks path traversal keys", async () => {
    expect(() => assertSafeStorageKey("../.env")).toThrow(BadRequestError);
    expect(() => assertSafeStorageKey("2026/11/..\\secret.png")).toThrow(
      BadRequestError
    );
    await expect(provider.read("../../package.json")).rejects.toThrow(
      BadRequestError
    );
    expect(sanitizeOriginalFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeOriginalFilename("..//secret photo.png")).toBe("secret-photo.png");
    expect(sanitizeOriginalFilename("..// secret photo.png")).toBe("secret-photo.png");
    expect(sanitizeOriginalFilename("---leading-dash.png")).toBe("leading-dash.png");
    expect(sanitizeOriginalFilename("...hidden.png")).toBe("hidden.png");
    expect(sanitizeOriginalFilename("---...")).toBe("upload");
  });
});
