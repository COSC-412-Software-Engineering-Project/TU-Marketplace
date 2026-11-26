// Photo rules and the upload step (api-integration-contract.md §8.1–§8.3, FL-1, D7).
// No React Native, Expo or Supabase imports: the real Storage client, file reader and UUID
// generator are passed in (see uploads.ts), so tests can run this in Node with fakes.

export const MAX_PHOTOS = 4; // FL-1
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // FL-1: 5 MB = 5,242,880 bytes, same as the bucket limit
export const BUCKET = 'listing-images';

/** The bucket's allowed types (database spec §6) → lowercase file extension. */
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};
const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
};

export const PHOTO_MESSAGES = {
  tooMany: `You can add up to ${MAX_PHOTOS} photos.`,
  tooLarge: 'This photo is larger than 5 MB.',
  badType: 'Choose a JPEG, PNG, WebP or HEIC photo.',
  uploadFailed: "Couldn't upload a photo. Check your connection and try again.",
  notSignedIn: 'Log in again before saving photos.',
} as const;

/** What the picker tells us about a photo (expo-image-picker ImagePickerAsset). */
export interface PickedPhoto {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
  fileName?: string | null;
}

export function isUploadedUrl(uri: string): boolean {
  return /^https:\/\//i.test(uri.trim());
}

/** Content type and lowercase extension for a picked photo, or null if the bucket won't accept it. */
export function photoType(photo: PickedPhoto): { contentType: string; ext: string } | null {
  const mime = photo.mimeType?.toLowerCase().trim();
  if (mime) {
    const ext = EXTENSIONS[mime];
    return ext ? { contentType: mime === 'image/jpg' ? 'image/jpeg' : mime, ext } : null;
  }
  // No mimeType reported: use the file name's extension, else JPEG (contract §8.1 fallback).
  const name = (photo.fileName || photo.uri).split('?')[0];
  const match = /\.([a-z0-9]+)$/i.exec(name);
  if (!match) return { contentType: 'image/jpeg', ext: 'jpg' };
  const contentType = EXTENSION_TYPES[match[1].toLowerCase()];
  return contentType ? { contentType, ext: EXTENSIONS[contentType] } : null;
}

/** Checks one picked photo before it is added to the form. Returns an error message or null. */
export function checkPickedPhoto(photo: PickedPhoto): string | null {
  if (typeof photo.fileSize === 'number' && photo.fileSize > MAX_PHOTO_BYTES) return PHOTO_MESSAGES.tooLarge;
  if (!photoType(photo)) return PHOTO_MESSAGES.badType;
  return null;
}

/** Thrown when a photo could not be uploaded. `message` is safe to show under Photos. */
export class PhotoUploadError extends Error {
  constructor(message: string) {
    super(message);
    Object.setPrototypeOf(this, PhotoUploadError.prototype);
    this.name = 'PhotoUploadError';
  }
}

/** The supabase-js Storage calls this needs: `supabase.storage.from('listing-images')`. */
export interface BucketClient {
  upload(path: string, body: ArrayBuffer, options: { contentType: string; upsert: boolean }):
    Promise<{ data: unknown; error: { message?: string; statusCode?: string | number } | null }>;
  getPublicUrl(path: string): { data: { publicUrl: string } };
  remove(paths: string[]): Promise<{ error: unknown }>;
}

export interface UploadDeps {
  bucket: BucketClient;
  userId: string;
  /** Reads a local picker URI into bytes (contract §8.1: `fetch(uri).arrayBuffer()`). */
  readBytes(uri: string): Promise<ArrayBuffer>;
  randomUUID(): string;
  /** Picker details remembered for a local URI (mimeType, fileSize), if any. */
  photoInfo(uri: string): PickedPhoto | undefined;
}

export interface UploadResult {
  /** Same order as the input; local URIs replaced by public URLs. */
  urls: string[];
  /** Storage paths uploaded by this call (to clean up if the save then fails). */
  uploadedPaths: string[];
}

function uploadErrorMessage(error: { message?: string; statusCode?: string | number } | null): string {
  const text = `${error?.statusCode ?? ''} ${error?.message ?? ''}`.toLowerCase();
  if (text.includes('413') || text.includes('maximum allowed size') || text.includes('too large')) return PHOTO_MESSAGES.tooLarge;
  if (text.includes('mime') || text.includes('invalid_mime_type') || text.includes('not supported')) return PHOTO_MESSAGES.badType;
  return PHOTO_MESSAGES.uploadFailed;
}

/**
 * Contract §8.1 steps 2–4: keep `https://` entries (existing or seeded photos), upload every
 * other entry to `<userId>/<uuid>.<ext>` in parallel, and return the public URLs in the original
 * order, so `[0]` stays the cover. If ANY upload fails, the photos this call did upload are
 * removed (best effort) and a PhotoUploadError is thrown, so the caller never calls the API.
 */
export async function uploadListingPhotos(images: string[], deps: UploadDeps): Promise<UploadResult> {
  if (images.length > MAX_PHOTOS) throw new PhotoUploadError(PHOTO_MESSAGES.tooMany);
  if (!deps.userId) throw new PhotoUploadError(PHOTO_MESSAGES.notSignedIn);

  const uploadedPaths: string[] = [];
  const results = await Promise.allSettled(images.map(async uri => {
    if (isUploadedUrl(uri)) return uri;
    const info = deps.photoInfo(uri) ?? { uri };
    const tooBigOrWrongType = checkPickedPhoto({ ...info, uri });
    if (tooBigOrWrongType) throw new PhotoUploadError(tooBigOrWrongType);
    const type = photoType({ ...info, uri })!;

    let bytes: ArrayBuffer;
    try {
      bytes = await deps.readBytes(uri);
    } catch {
      throw new PhotoUploadError(PHOTO_MESSAGES.uploadFailed);
    }
    if (bytes.byteLength > MAX_PHOTO_BYTES) throw new PhotoUploadError(PHOTO_MESSAGES.tooLarge);

    const path = `${deps.userId}/${deps.randomUUID().toLowerCase()}.${type.ext}`;
    let response: Awaited<ReturnType<BucketClient['upload']>>;
    try {
      response = await deps.bucket.upload(path, bytes, { contentType: type.contentType, upsert: false });
    } catch {
      throw new PhotoUploadError(PHOTO_MESSAGES.uploadFailed);
    }
    if (response.error) throw new PhotoUploadError(uploadErrorMessage(response.error));
    uploadedPaths.push(path);
    return deps.bucket.getPublicUrl(path).data.publicUrl;
  }));

  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) {
    await removeUploadedPhotos(deps.bucket, uploadedPaths);
    const reason = failed.reason;
    throw reason instanceof PhotoUploadError ? reason : new PhotoUploadError(PHOTO_MESSAGES.uploadFailed);
  }
  return { urls: results.map(r => (r as PromiseFulfilledResult<string>).value), uploadedPaths };
}

/** Best-effort cleanup of files from a save that did not complete. Never throws. */
export async function removeUploadedPhotos(bucket: BucketClient, paths: string[]): Promise<void> {
  if (!paths.length) return;
  try {
    await bucket.remove(paths);
  } catch {
    // Orphaned files are harmless and out of scope for Nov 30 (contract §8.2).
  }
}
