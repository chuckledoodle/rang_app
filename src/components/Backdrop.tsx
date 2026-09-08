import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import type { GroupPhoto } from "@/lib/photos";

// The main screen's background: every member's photo, one at a time,
// aspect-filled, with a soft crossfade. Like a photo on a mantelpiece.

const SLIDE_MS = 7000;
const FADE_MS = 900;

export function Backdrop({ photos }: { photos: GroupPhoto[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
    if (photos.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % photos.length), SLIDE_MS);
    return () => clearInterval(timer);
  }, [photos]);

  const photo = photos[index] ?? photos[0];
  if (!photo) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={{ uri: photo.url, cacheKey: `${photo.userId}-${photo.version}` }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={{ duration: FADE_MS, effect: "cross-dissolve" }}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
