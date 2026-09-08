import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { updateMembership } from "./data";
import { supabase } from "./supabase";
import type { GroupMember } from "./types";

// One photo per member per group, stored at photos/<group>/<user>.jpg.
// Resized on device to ~1500 px on the long edge, JPEG, a few hundred KB.

const BUCKET = "photos";
const MAX_EDGE = 1500;
const TARGET_BYTES = 400 * 1024;
const SIGNED_URL_SECONDS = 60 * 60;

export function photoPath(groupId: string, userId: string): string {
  return `${groupId}/${userId}.jpg`;
}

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

/** Resizes and compresses to a JPEG under the byte cap. */
export async function prepareJpeg(asset: ImagePicker.ImagePickerAsset): Promise<ArrayBuffer> {
  const context = ImageManipulator.manipulate(asset.uri);
  const landscape = asset.width >= asset.height;
  const edge = landscape ? asset.width : asset.height;
  if (edge > MAX_EDGE) {
    context.resize(landscape ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const image = await context.renderAsync();

  let quality = 0.82;
  for (;;) {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
    const bytes = await (await fetch(saved.uri)).arrayBuffer();
    if (bytes.byteLength <= TARGET_BYTES || quality <= 0.4) return bytes;
    quality = Math.max(0.4, quality - 0.15);
  }
}

export async function uploadPhoto(
  groupId: string,
  userId: string,
  currentVersion: number,
  bytes: ArrayBuffer,
): Promise<number> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(photoPath(groupId, userId), bytes, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  const version = currentVersion + 1;
  await updateMembership(groupId, userId, { photo_version: version });
  return version;
}

export async function removePhoto(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([photoPath(groupId, userId)]);
  if (error) throw error;
  await updateMembership(groupId, userId, { photo_version: 0 });
}

export type GroupPhoto = { userId: string; version: number; url: string };

/** Signed URLs for every member photo in a group, in member order. */
export async function fetchGroupPhotos(
  groupId: string,
  members: GroupMember[],
): Promise<GroupPhoto[]> {
  const withPhoto = members.filter((m) => m.photo_version > 0);
  if (withPhoto.length === 0) return [];
  const paths = withPhoto.map((m) => photoPath(groupId, m.user_id));
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, SIGNED_URL_SECONDS);
  if (error) throw error;
  return withPhoto.flatMap((m, i) => {
    const url = data[i]?.signedUrl;
    return url ? [{ userId: m.user_id, version: m.photo_version, url }] : [];
  });
}
