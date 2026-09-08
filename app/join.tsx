import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { spacing } from "@/theme";
import { Button, Screen, Serif } from "@/ui";

// Join flow. Built out in the next milestone.
export default function Join() {
  const router = useRouter();
  return (
    <Screen>
      <View style={styles.top}>
        <Serif>Join a group</Serif>
      </View>
      <Button title="Back" kind="quiet" onPress={() => router.back()} style={styles.back} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flex: 1, justifyContent: "center" },
  back: { marginBottom: spacing.xl },
});
