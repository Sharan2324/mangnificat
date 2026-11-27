import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { sha256Hex } from "@/lib/auth/crypto";
import { getEnv } from "@/lib/env";
import { BadRequestError, NotFoundError } from "@/lib/errors/app-error";
import type {
  MediaStorageProvider,
  SaveUploadInput,
  StoredFileDescriptor,
} from "./types";

export const ALLOWED_MEDIA_SIGNATURES: ReadonlyArray<{
  mimeType: string;
  extension: string;
  matches: (buf: Buffer) => boolean;
}> = [
  {
    mimeType: "image/png",
    extension: ".png",
    matches: (b) =>
      b.length >= 12 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    mimeType: "image/jpeg",
    extension: ".jpg",
    matches: (b) =>
      b.length >= 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mimeType: "image/gif",
    extension: ".gif",
    matches: (b) =>
      b.length >= 12 &&
      (b.subarray(0, 6).toString("ascii") === "GIF87a" ||
        b.subarray(0, 6).toString("ascii") === "GIF89a"),
  },
  {
    mimeType: "image/webp",
    extension: ".webp",
    matches: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString("ascii") === "RIFF" &&
      b.subarray(8, 12).toString("ascii") === "WEBP",
  },
  {
    mimeType: "application/pdf",
    extension: ".pdf",
    matches: (b) =>
      b.length >= 8 && b.subarray(0, 5).toString("ascii") === "%PDF-",
  },
];

export function detectAllowedFileType(buffer: Buffer): {
  mimeType: string;
  extension: string;
} {
  for (const sig of ALLOWED_MEDIA_SIGNATURES) {
    if (sig.matches(buffer)) {
      return { mimeType: sig.mimeType, extension: sig.extension };
    }
  }
  throw new BadRequestError(
    "Unsupported or unsafe file content. Only PNG, JPEG, GIF, WEBP, and PDF files are permitted."
  );
}

export function sanitizeOriginalFilename(rawName: string): string {
  const normalized = rawName.replace(/\\/g, "/");
  const base = path.posix.basename(normalized).replace(/[^a-zA-Z0-9._-]/g, "-");
  const trimmed = base.replace(/^[.-]+|[.-]+$/g, "");
  return trimmed.slice(0, 120).replace(/[.-]+$/g, "") || "upload";
}

export function assertSafeStorageKey(storageKey: string): void {
  if (
    !storageKey ||
    storageKey.includes("..") ||
    storageKey.includes("\\") ||
    path.isAbsolute(storageKey) ||
    !/^[a-zA-Z0-9/_-]+\.[a-z0-9]+$/.test(storageKey)
  ) {
    throw new BadRequestError("Invalid storage key");
  }
}

export class LocalMediaStorageProvider implements MediaStorageProvider {
  public readonly providerName = "LOCAL" as const;
  private readonly rootDir: string;
  private readonly maxBytes: number;

  constructor(options?: { rootDir?: string; maxBytes?: number }) {
    const env = getEnv();
    this.rootDir = path.resolve(
      process.cwd(),
      options?.rootDir ?? env.LOCAL_UPLOAD_DIR
    );
    this.maxBytes = options?.maxBytes ?? env.MEDIA_MAX_FILE_BYTES;
  }

  private resolveSafePath(storageKey: string): string {
    assertSafeStorageKey(storageKey);
    const resolved = path.resolve(this.rootDir, storageKey);
    const normalizedRoot = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (!resolved.startsWith(normalizedRoot)) {
      throw new BadRequestError("Path traversal attempt rejected");
    }
    return resolved;
  }

  public async save(input: SaveUploadInput): Promise<StoredFileDescriptor> {
    if (input.buffer.length === 0) {
      throw new BadRequestError("Uploaded file is empty");
    }
    if (input.buffer.length > this.maxBytes) {
      throw new BadRequestError(
        `File exceeds maximum allowed size of ${this.maxBytes} bytes`
      );
    }

    const detected = detectAllowedFileType(input.buffer);

    if (
      input.declaredMimeType &&
      input.declaredMimeType !== "application/octet-stream" &&
      input.declaredMimeType.toLowerCase() !== detected.mimeType
    ) {
      throw new BadRequestError(
        "File content does not match declared MIME type"
      );
    }

    const now = new Date();
    const prefix = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const randomName = crypto.randomUUID();
    const storageKey = `${prefix}/${randomName}${detected.extension}`;
    const targetPath = this.resolveSafePath(storageKey);

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, input.buffer, { flag: "wx" });

    return {
      storageProvider: "LOCAL",
      storageKey,
      originalFilename: sanitizeOriginalFilename(input.originalFilename),
      mimeType: detected.mimeType,
      sizeBytes: input.buffer.length,
      sha256: sha256Hex(input.buffer),
    };
  }

  public async read(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
        throw new NotFoundError("Stored media file not found");
      }
      throw err;
    }
  }

  public async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    await fs.rm(targetPath, { force: true });
  }
}
