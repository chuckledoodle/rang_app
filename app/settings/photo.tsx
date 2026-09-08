import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { fetchGroupPhotos, pickPhoto, prepareJpeg, removePhoto, uploadPhoto } from "@/lib/photos";
import { useApp } from "@/lib/store";
import { radius, spacing, useTheme } from "@/theme";
import { Body, Button, ErrorText, FormScreen, Heading } from "@/ui";

// One photo for this group. Optional, replaceable, removable.
export default function Photo() {
  const router = useRouter();
  const theme = useTheme();
  const { userId, currentGroup, refresh } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groupId = currentGroup?.id;
  const version = currentGroup?.photo_version ?? 0;
  const hasPhoto = version > 0;

  useEffect(() => {
    if (!groupId || !userId || !hasPhoto) {
      setUrl(null);
      return;
    }
    fetchGroupPhotos(groupId, [{ user_id: userId, display_name: "", photo_version: version }])
      .then((p) => setUrl(p[0]?.url ?? null))
      .catch(() => setUrl(null));
  }, [groupId, userId, hasPhoto, version]);

  async function choose() {
    if (!groupId || !userId) return;
    setError(null);
    try {
      const asset = await pickPhoto();
      if (!asset) return;
      setBusy(true);
      const bytes = await prepareJpeg(asset);
      await uploadPhoto(groupId, userId, version, bytes);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!groupId || !userId) return;
    setBusy(true);
    setError(null);
    try {
      await removePhoto(groupId, userId);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      onBack={() => router.back()}
      footer={
        <>
          <Button title={hasPhoto ? "Replace photo" : "Choose a photo"} onPress={choose} disabled={busy} />
          {hasPhoto ? <Button title="Remove photo" kind="quiet" onPress={remove} disabled={busy} /> : null}
        </>
      }
    >
      <Heading>Your photo</Heading>
      <Body muted>Shown to everyone in {currentGroup?.name ?? "the group"}'s group, as the background.</Body>
      <ErrorText>{error}</ErrorText>
      <View style={[styles.frame, { backgroundColor: theme.surface }]}>
        {url ? (
          <Image
            source={{ uri: url, cacheKey: `${userId}-${version}` }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={300}
          />
        ) : null}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    maxHeight: 420,
    borderRadius: radius.control,
    overflow: "hidden",
    marginTop: spacing.sm,
  },
});
