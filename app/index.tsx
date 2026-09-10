import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { shouldPromptNow } from "@/lib/applePrompt";
import { useApp } from "@/lib/store";
import { spacing } from "@/theme";
import { Button, Heading, Screen, Stack } from "@/ui";

// Entry point. Members go straight to their group; a half-finished join or
// start flow resumes where it stopped; everyone else sees two choices.
export default function Index() {
  const router = useRouter();
  const { ready, groups, onboardedGroupIds, currentGroup, profile } = useApp();
  const appleLinked = profile?.apple_linked ?? false;
  const [applePrompt, setApplePrompt] = useState<boolean | null>(null);

  const unfinished = groups.find((g) => !onboardedGroupIds.has(g.id));
  const settled = ready && !unfinished && currentGroup !== null;

  useEffect(() => {
    if (!settled) return;
    if (appleLinked) {
      setApplePrompt(false);
      return;
    }
    shouldPromptNow().then(setApplePrompt).catch(() => setApplePrompt(false));
  }, [settled, appleLinked]);

  if (!ready) return null;
  if (unfinished) {
    return <Redirect href={{ pathname: "/onboarding/name", params: { group: unfinished.id } }} />;
  }
  if (currentGroup) {
    if (applePrompt === null) return null;
    return <Redirect href={applePrompt ? "/apple" : "/group"} />;
  }

  return (
    <Screen>
      <View style={styles.top}>
        <Heading>Rang</Heading>
      </View>
      <Stack style={styles.choices}>
        <Button title="Join a group" onPress={() => router.push("/join")} />
        <Button title="Start a group" kind="secondary" onPress={() => router.push("/start")} />
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flex: 1,
    justifyContent: "center",
  },
  choices: {
    paddingBottom: spacing.xl,
  },
});
