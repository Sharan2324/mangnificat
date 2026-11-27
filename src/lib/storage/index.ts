import { getEnv } from "@/lib/env";
import { LocalMediaStorageProvider } from "./local-storage";
import type { MediaStorageProvider } from "./types";

export type { MediaStorageProvider, SaveUploadInput, StoredFileDescriptor } from "./types";
export {
  ALLOWED_MEDIA_SIGNATURES,
  assertSafeStorageKey,
  detectAllowedFileType,
  LocalMediaStorageProvider,
  sanitizeOriginalFilename,
} from "./local-storage";

export function getMediaStorageProvider(options?: {
  rootDir?: string;
  maxBytes?: number;
}): MediaStorageProvider {
  const env = getEnv();
  if (env.MEDIA_STORAGE_PROVIDER === "local") {
    return new LocalMediaStorageProvider(options);
  }
  throw new Error(`Unsupported storage provider: ${env.MEDIA_STORAGE_PROVIDER}`);
}
