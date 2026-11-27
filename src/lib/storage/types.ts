export interface StoredFileDescriptor {
  storageProvider: "LOCAL";
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

export interface SaveUploadInput {
  buffer: Buffer;
  originalFilename: string;
  declaredMimeType?: string;
}

export interface MediaStorageProvider {
  readonly providerName: "LOCAL";
  save(input: SaveUploadInput): Promise<StoredFileDescriptor>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}
