import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import type { MyGroup } from "@/lib/types";
import { radius, spacing, useTheme } from "@/theme";

// A small menu that drops down from the button itself, listing the groups.
// Tapping outside closes it. Shown only when there is more than one group.

export function GroupMenu({
  groups,
  current,
  onSelect,
  style,
  align = "left",
}: {
  groups: MyGroup[];
  current: MyGroup;
  onSelect: (id: string) => void;
  style?: StyleProp<ViewStyle>;
  align?: "left" | "right";
}) {
  const theme = useTheme();
  const trigger = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 0, y: 0, width: 0 });

  function show() {
    trigger.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y: y + height + spacing.xs, width });
      setOpen(true);
    });
  }

  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel="Switch group"
        onPress={show}
        hitSlop={12}
        style={style}
      >
        <Text style={[styles.triggerText, { color: theme.muted }]}>{current.name} ⌄</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)}>
          <View
            style={[
              styles.menu,
              { backgroundColor: theme.surface, top: anchor.y },
              align === "left" ? { left: anchor.x } : { right: spacing.lg },
            ]}
          >
            {groups.map((g) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                onPress={() => {
                  setOpen(false);
                  if (g.id !== current.id) onSelect(g.id);
                }}
                style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
              >
                <Text
                  style={[
                    styles.itemText,
                    { color: theme.text, fontWeight: g.id === current.id ? "600" : "400" },
                  ]}
                >
                  {g.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  triggerText: {
    fontSize: 15,
  },
  menu: {
    position: "absolute",
    minWidth: 180,
    borderRadius: radius.control,
    paddingVertical: spacing.xs,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  item: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
  },
  itemText: {
    fontSize: 17,
  },
});
