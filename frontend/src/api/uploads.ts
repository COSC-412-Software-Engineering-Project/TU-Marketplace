// Photo upload before create/edit (api-integration-contract.md §8.1–§8.2, D7, FL-1).
// The app uploads straight to the public `listing-images` bucket as the signed-in student
// (their Supabase session; Storage policies allow writing only to `<their user id>/`), then
// sends the public URLs to Express, which checks them again (§8.3).
// Mock mode keeps local photo URIs, exactly like the prototype.
import * as Crypto from 'expo-crypto';
import { getSupabase } from '../lib/supabase';
import { isMockApi } from './config';
import { ApiError } from './errors';
import {
  BUCKET, PHOTO_MESSAGES, PhotoUploadError, removeUploadedPhotos, uploadListingPhotos, type PickedPhoto,
} from './photoUpload';

export { isUploadedUrl } from './photoUpload';

/** Picker details (mimeType, fileSize) by local URI, kept until the photo is uploaded. */
const pickedPhotos = new Map<string, PickedPhoto>();

/** ListingForm calls this for each photo the student picks. */
export function rememberPickedPhotos(photos: PickedPhoto[]): void {
  for (const photo of photos) pickedPhotos.set(photo.uri, photo);
}

export interface PreparedImages {
  /** Public URLs (and kept existing URLs), in the order the student chose. */
  images: string[];
  /** Removes the files this save uploaded. Call it if the API call then fails. */
  discardUploads(): Promise<void>;
}

function photoError(message: string): ApiError {
  return new ApiError(0, 'UPLOAD_FAILED', message, { images: message });
}

export async function prepareImagesForSave(images: string[]): Promise<PreparedImages> {
  const noop = async () => undefined;
  if (isMockApi()) return { images: [...images], discardUploads: noop };

  const supabase = getSupabase();
  if (!supabase) throw photoError(PHOTO_MESSAGES.uploadFailed);
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id ?? '';
  const bucket = supabase.storage.from(BUCKET);

  try {
    const result = await uploadListingPhotos(images, {
      bucket,
      userId,
      // Contract §8.1 [VERIFY V4 on iPhone]: read the picked file into bytes.
      readBytes: async uri => (await fetch(uri)).arrayBuffer(),
      randomUUID: () => Crypto.randomUUID(),
      photoInfo: uri => pickedPhotos.get(uri),
    });
    return {
      images: result.urls,
      discardUploads: () => removeUploadedPhotos(bucket, result.uploadedPaths),
    };
  } catch (error) {
    throw photoError(error instanceof PhotoUploadError ? error.message : PHOTO_MESSAGES.uploadFailed);
  }
}
