import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { spacing } from "@/theme";
import { Button, Screen, Serif, Stack } from "@/ui";

// First screen. No login, no explanation. Two choices.
export default function Welcome() {
  const router = useRouter();
  return (
    <Screen>
      <View style={styles.top}>
        <Serif>Rang</Serif>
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
