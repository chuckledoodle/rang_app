import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { ActionSheetIOS, Alert, ScrollView, StyleSheet, Text } from "react-native";

import { Row, Section } from "@/components/Row";
import { api } from "@/lib/api";
import { forgetSession } from "@/lib/pb";
import { groupPhotos } from "@/lib/photos";
import { useApp } from "@/lib/store";
import { formatTime } from "@/lib/time";
import { spacing, useTheme } from "@/theme";
import { BackLink, Heading, Screen } from "@/ui";

// Settings. The group dropdown at the top is the only way to switch groups.
// Creator-only rows appear for the creator and are never labeled as such.
export default function Settings() {
  const router = useRouter();
  const theme = useTheme();
  const { userId, groups, currentGroup, profile, fileToken, selectGroup, refresh } = useApp();
  const appleLinked = profile?.apple_linked ?? false;

  const group = currentGroup;
  const me = group?.members.find((m) => m.id === userId);
  const myPhoto = me?.photo && fileToken ? groupPhotos([me], fileToken)[0] : null;

  function chooseGroup() {
    if (groups.length < 2) return;
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...groups.map((g) => g.name), "Cancel"], cancelButtonIndex: groups.length },
      (i) => {
        if (i < groups.length) selectGroup(groups[i].id);
      },
    );
  }

  function leaveGroup() {
    if (!group) return;
    Alert.alert(`Leave ${group.name}'s group?`, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: async () => {
          await api.leaveGroup(group.id);
          await refresh();
          router.replace("/");
        },
      },
    ]);
  }

  function deleteAccount() {
    Alert.alert(
      "Delete your account?",
      "This removes you from every group and deletes your photos.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await api.deleteAccount();
            await forgetSession();
            await refresh();
            router.replace("/");
          },
        },
      ],
    );
  }

  const cadence =
    group?.cadence_days == null
      ? "Off"
      : group.cadence_days === 1
        ? "Every day"
        : `Every ${group.cadence_days} days`;

  return (
    <Screen>
      <BackLink onPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Heading>Settings</Heading>

        {group ? (
          <>
            <Section>
              <Row
                label="Group"
                value={group.name}
                action
                trailing={
                  groups.length > 1 ? (
                    <Text style={[styles.dropdown, { color: theme.muted }]}>⌄</Text>
                  ) : null
                }
                onPress={groups.length > 1 ? chooseGroup : undefined}
              />
            </Section>

            <Section title={group.name}>
              <Row
                label="Your group slideshow photo"
                value={me?.photo ? undefined : "None"}
                trailing={
                  myPhoto ? (
                    <Image
                      source={{ uri: myPhoto.url, cacheKey: myPhoto.cacheKey }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  ) : null
                }
                onPress={() => router.push("/settings/photo")}
              />
              <Row label="Reminder" value={cadence} onPress={() => router.push("/settings/cadence")} />
              <Row label="Members" onPress={() => router.push("/settings/members")} />
              {group.is_creator ? (
                <>
                  <Row label="Name" value={group.name} onPress={() => router.push("/settings/group-name")} />
                  <Row label="Phone number" value={group.phone_e164} onPress={() => router.push("/settings/phone")} />
                  <Row label="Invite code" onPress={() => router.push("/settings/invite")} />
                </>
              ) : null}
              <Row label="Leave group" accent action onPress={leaveGroup} />
            </Section>
          </>
        ) : null}

        <Section title="You">
          <Row label="Your name" value={profile?.name} onPress={() => router.push("/settings/name")} />
          <Row
            label="Reminder time"
            value={profile ? formatTime(profile.reminder_time) : undefined}
            onPress={() => router.push("/settings/reminder-time")}
          />
          {appleLinked ? (
            <Row label="Signed in with Apple" />
          ) : (
            <Row
              label="Sign in with Apple"
              subtitle="So you can get back in if you ever switch phones"
              onPress={() => router.push("/settings/apple")}
            />
          )}
        </Section>

        <Section>
          <Row label="Join another group" onPress={() => router.push("/join")} />
          <Row label="Start another group" onPress={() => router.push("/start")} />
        </Section>

        <Section>
          <Row label="Delete account" accent action onPress={deleteAccount} />
        </Section>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dropdown: {
    fontSize: 20,
    lineHeight: 22,
    marginTop: -6,
  },
  thumb: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  content: {
    gap: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
});
