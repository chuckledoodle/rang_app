import { Redirect, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActionSheetIOS, Pressable, StyleSheet, Text, View } from "react-native";

import { Image } from "expo-image";

import { Backdrop } from "@/components/Backdrop";
import { api } from "@/lib/api";
import { useCallPrompt } from "@/lib/callPrompt";
import { lastCallLine } from "@/lib/lastCall";
import { groupPhotos } from "@/lib/photos";
import { useApp } from "@/lib/store";
import { fonts, radius, spacing, useTheme } from "@/theme";
import { Body, Button, Screen, Serif } from "@/ui";

// The main screen: the photos, the circle, one line under it. Settings sits
// quietly in a corner. Notices for the creator appear once, then go away.
export default function Group() {
  const router = useRouter();
  const theme = useTheme();
  const { ready, groups, currentGroup, fileToken, refresh, selectGroup } = useApp();
  const { dial, showPrompt, dismissPrompt } = useCallPrompt(currentGroup);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ack: () => Promise<void> } | null>(null);

  const groupId = currentGroup?.id;
  const groupName = currentGroup?.name;

  function chooseGroup() {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...groups.map((g) => g.name), "Cancel"], cancelButtonIndex: groups.length },
      (i) => {
        if (i < groups.length) selectGroup(groups[i].id).catch(() => {});
      },
    );
  }
  const isCreator = currentGroup?.is_creator ?? false;
  const creatorNoticePending = currentGroup?.creator_notice_pending ?? false;

  const members = currentGroup?.members;
  const photos = useMemo(
    () => (members && fileToken ? groupPhotos(members, fileToken) : []),
    [members, fileToken],
  );

  // Creator notices: the role passed to them, or the code was rotated.
  useEffect(() => {
    if (!groupId || !isCreator) {
      setNotice(null);
      return;
    }
    if (creatorNoticePending) {
      setNotice({
        text: `The invite code for ${groupName} is now yours. It's in settings.`,
        ack: async () => {
          await api.markCreatorNoticeSeen(groupId);
          await refresh();
        },
      });
      return;
    }
    api
      .inviteCode(groupId)
      .then((r) => {
        if (r.rotated) {
          setNotice({
            text: `Here's a new invite code for ${groupName}: ${r.invite_code}`,
            ack: async () => {
              await api.markInviteCodeSeen(groupId);
            },
          });
        }
      })
      .catch(() => {});
  }, [groupId, groupName, isCreator, creatorNoticePending, refresh]);

  if (!ready) return null;
  if (!currentGroup) return <Redirect href="/" />;

  const group = currentGroup;
  const hasPhotos = photos.length > 0;
  const pill = hasPhotos ? [styles.pill, { backgroundColor: theme.background }] : null;

  async function confirmCall() {
    setSaving(true);
    try {
      await api.recordCall(group.id);
      await refresh();
    } catch {
      // Offline. The button stays; they can try again.
    } finally {
      setSaving(false);
      dismissPrompt();
    }
  }

  async function acknowledge() {
    const n = notice;
    setNotice(null);
    if (n) await n.ack().catch(() => {});
  }

  return (
    <Screen>
      <Backdrop photos={photos} />

      <View style={styles.topBar}>
        {groups.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch group"
            onPress={chooseGroup}
            hitSlop={12}
            style={[styles.settings, pill]}
          >
            <Text style={[styles.settingsText, { color: theme.muted }]}>{group.name} ⌄</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/settings")}
          hitSlop={12}
          style={[styles.settings, pill]}
        >
          <Text style={[styles.settingsText, { color: theme.muted }]}>Settings</Text>
        </Pressable>
      </View>

      {notice ? (
        <View style={[styles.notice, { backgroundColor: theme.surface }]}>
          <Body>{notice.text}</Body>
          <Button title="OK" kind="quiet" onPress={acknowledge} />
        </View>
      ) : null}

      <View style={styles.center}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Call ${group.name}`}
          onPress={dial}
          style={({ pressed }) => [
            styles.circle,
            { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Image
            source={require("../assets/handset.png")}
            style={styles.handset}
            tintColor={theme.onAccent}
            contentFit="contain"
            accessibilityIgnoresInvertColors
          />
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            style={[styles.circleName, { color: theme.onAccent, fontFamily: fonts.serif }]}
          >
            {group.name}
          </Text>
        </Pressable>

        {showPrompt ? (
          <View style={[styles.prompt, { backgroundColor: theme.surface }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss"
              onPress={dismissPrompt}
              hitSlop={12}
              style={styles.promptClose}
            >
              <Text style={[styles.promptCloseText, { color: theme.muted }]}>×</Text>
            </Pressable>
            <Body style={styles.promptText}>Did you get to talk to {group.name}?</Body>
            <View style={styles.promptButtons}>
              <Button title="Yes" onPress={confirmCall} disabled={saving} style={styles.promptButton} />
              <Button title="No answer" kind="secondary" onPress={dismissPrompt} style={styles.promptButton} />
            </View>
          </View>
        ) : (
          <View style={pill}>
            <Serif style={styles.lastCall}>{lastCallLine(group.last_call_at)}</Serif>
          </View>
        )}
      </View>

      <View style={styles.bottom}>
        <Button title="I just called" kind="quiet" onPress={confirmCall} disabled={saving} style={pill} />
      </View>
    </Screen>
  );
}

const CIRCLE = 176;

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  settings: {
    paddingVertical: spacing.xs,
  },
  settingsText: {
    fontSize: 15,
  },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    opacity: 0.92,
  },
  notice: {
    borderRadius: radius.control,
    padding: spacing.md,
    gap: spacing.xs,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.sm,
  },
  handset: {
    width: 30,
    height: 30,
  },
  circleName: {
    fontSize: 26,
    lineHeight: 32,
    textAlign: "center",
  },
  lastCall: {
    fontSize: 22,
    lineHeight: 28,
    textAlign: "center",
  },
  prompt: {
    alignSelf: "stretch",
    borderRadius: radius.control,
    padding: spacing.md,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  promptClose: {
    position: "absolute",
    top: spacing.xs,
    right: spacing.sm,
    padding: spacing.xs,
  },
  promptCloseText: {
    fontSize: 22,
    lineHeight: 24,
  },
  promptText: {
    textAlign: "center",
  },
  promptButtons: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  promptButton: {
    flex: 1,
  },
  bottom: {
    paddingBottom: spacing.lg,
    alignItems: "center",
  },
});
