import { fetch as expoFetch } from "expo/fetch";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { pb } from "./pb";
import type { Member } from "./types";

// One photo per member per group, a record in the `photos` collection with a
// protected file. Resized on device to ~1500 px on the long edge, JPEG, a
// few hundred KB. Files are served with a short-lived token.

const MAX_EDGE = 1500;
const TARGET_BYTES = 400 * 1024;

/** Opens the photo library. Returns null if they picked nothing. */
export async function pickPhoto(): Promise<ImagePicker.ImagePickerAsset | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  return result.assets[0];
}

/** Resizes and compresses to a JPEG file under the byte cap. Returns its uri. */
export async function prepareJpeg(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri);
  const landscape = asset.width >= asset.height;
  const edge = landscape ? asset.width : asset.height;
  if (edge > MAX_EDGE) context.resize(landscape ? { width: MAX_EDGE } : { height: MAX_EDGE });
  const image = await context.renderAsync();

  let quality = 0.82;
  for (;;) {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
    const size = (await (await fetch(saved.uri)).blob()).size;
    if (size <= TARGET_BYTES || quality <= 0.4) return saved.uri;
    quality = Math.max(0.4, quality - 0.15);
  }
}

/** Creates or replaces the member's photo record for a group.
 *  Multipart upload goes through Expo's fetch, which serializes Blob parts
 *  itself; React Native's fetch dropped the request with a file part. */
export async function uploadPhoto(
  groupId: string,
  userId: string,
  existingPhotoId: string | null,
  fileUri: string,
): Promise<void> {
  const blob = await (await fetch(fileUri)).blob();
  const form = new FormData();
  form.append("group", groupId);
  form.append("user", userId);
  form.append("photo", blob, "photo.jpg");
  const options = { fetch: expoFetch as unknown as typeof globalThis.fetch };
  if (existingPhotoId) await pb.collection("photos").update(existingPhotoId, form, options);
  else await pb.collection("photos").create(form, options);
}

export async function removePhoto(photoId: string): Promise<void> {
  await pb.collection("photos").delete(photoId);
}

/** A token that lets this user load protected photo files. */
export function fetchFileToken(): Promise<string> {
  return pb.files.getToken();
}

export type GroupPhoto = { userId: string; cacheKey: string; url: string };

/** URLs for every member photo in a group, in member order. */
export function groupPhotos(members: Member[], token: string): GroupPhoto[] {
  return members.flatMap((m) => {
    if (!m.photo) return [];
    const url = pb.files.getURL({ collectionName: "photos", id: m.photo.id }, m.photo.filename, { token });
    return [{ userId: m.id, cacheKey: `${m.id}-${m.photo.filename}`, url }];
  });
}
