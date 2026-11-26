// Photo-upload step that runs before create/edit (api-integration-contract.md §8.1, D7).
//
// Real uploads to Supabase Storage are a separate R1 task (team plan F12–F13). Until then:
// - mock mode keeps local photo URIs, exactly like the prototype;
// - HTTP mode keeps photos that are already https:// URLs (existing or seeded photos), and
//   refuses new local photos with a clear message under Photos instead of sending device URIs
//   that the server would reject (contract §8.3, rule A).
import { isMockApi } from './config';
import { ApiError } from './errors';

export function isUploadedUrl(uri: string): boolean {
  return /^https:\/\//i.test(uri.trim());
}

export async function prepareImagesForSave(images: string[]): Promise<string[]> {
  if (isMockApi()) return [...images];
  if (images.some(uri => !isUploadedUrl(uri))) {
    throw new ApiError(0, 'UPLOAD_NOT_AVAILABLE', 'Photo upload is not connected yet.', {
      images: 'New photos can’t be uploaded yet. Photo upload to Supabase Storage is still being connected.',
    });
  }
  return [...images];
}
