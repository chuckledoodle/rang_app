import { Redirect, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useApp } from "@/lib/store";
import { spacing } from "@/theme";
import { Button, Heading, Screen, Stack } from "@/ui";

// Entry point. Members go straight to their group; a half-finished join or
// start flow resumes where it stopped; everyone else sees two choices.
export default function Index() {
  const router = useRouter();
  const { ready, groups, onboardedGroupIds, currentGroup } = useApp();

  if (!ready) return null;

  const unfinished = groups.find((g) => !onboardedGroupIds.has(g.id));
  if (unfinished) {
    return <Redirect href={{ pathname: "/onboarding/name", params: { group: unfinished.id } }} />;
  }
  if (currentGroup) return <Redirect href="/group" />;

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
