import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { COUNTRIES, type Country } from "@/lib/phone";
import { radius, spacing, useTheme } from "@/theme";
import { Body, Button, Field } from "@/ui";

// Country code plus national number. The country opens a plain list.

export function PhoneField({
  country,
  national,
  onChangeCountry,
  onChangeNational,
  autoFocus,
}: {
  country: Country;
  national: string;
  onChangeCountry: (c: Country) => void;
  onChangeNational: (s: string) => void;
  autoFocus?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Country: ${country.name}`}
        onPress={() => setOpen(true)}
        style={[styles.country, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Text style={[styles.countryText, { color: theme.text }]}>
          {country.code} +{country.dial}
        </Text>
      </Pressable>
      <Field
        style={styles.number}
        value={national}
        onChangeText={onChangeNational}
        placeholder="Their phone number"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoFocus={autoFocus}
      />

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={[styles.modal, { backgroundColor: theme.background }]}>
          <FlatList
            data={COUNTRIES}
            keyExtractor={(c) => c.code}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onChangeCountry(item);
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.item, pressed && { backgroundColor: theme.surface }]}
              >
                <Body>{item.name}</Body>
                <Body muted>+{item.dial}</Body>
              </Pressable>
            )}
          />
          <Button title="Cancel" kind="quiet" onPress={() => setOpen(false)} style={styles.cancel} />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm },
  country: {
    minHeight: 54,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    justifyContent: "center",
  },
  countryText: { fontSize: 17, fontVariant: ["tabular-nums"] },
  number: { flex: 1 },
  modal: { flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  item: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.control,
  },
  cancel: { marginHorizontal: spacing.lg, marginBottom: spacing.md },
});
