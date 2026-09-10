import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { groupPhotos, pickPhoto, prepareJpeg, removePhoto, uploadPhoto } from "@/lib/photos";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { radius, spacing, useTheme } from "@/theme";
import { Body, Button, ErrorText, FormScreen, Heading } from "@/ui";

// One photo for this group. Optional, replaceable, removable.
export default function Photo() {
  const router = useRouter();
  const theme = useTheme();
  const { userId, currentGroup, fileToken, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groupId = currentGroup?.id;
  const me = currentGroup?.members.find((m) => m.id === userId) ?? null;
  const hasPhoto = !!me?.photo;
  const mine = me && fileToken ? groupPhotos([me], fileToken)[0] ?? null : null;

  async function choose() {
    if (!groupId || !userId) return;
    setError(null);
    try {
      const asset = await pickPhoto();
      if (!asset) return;
      setBusy(true);
      const uri = await prepareJpeg(asset);
      await uploadPhoto(groupId, userId, me?.photo?.id ?? null, uri);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!me?.photo) return;
    setBusy(true);
    setError(null);
    try {
      await removePhoto(me.photo.id);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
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
        {mine ? (
          <Image
            source={{ uri: mine.url, cacheKey: mine.cacheKey }}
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
