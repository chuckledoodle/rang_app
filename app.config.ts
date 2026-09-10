import type { ExpoConfig } from "expo/config";

// The one place for the app's identity. Everything else reads from here
// (app code via expo-constants).
export const APP_NAME = "Rang";
const SLUG = "rang";
// Placeholder until the bundle ID is registered in the Apple developer portal.
const BUNDLE_ID = "com.charliegerard.rang";
// Universal links and the website. The backend lives at api.<domain>.
const UNIVERSAL_LINK_DOMAIN = "getrang.com";

// Palette, mirrored in src/theme.ts.
const OAT = "#F3EBDD";
const OAT_DARK = "#1E1A16";

const config: ExpoConfig = {
  name: APP_NAME,
  slug: SLUG,
  version: "1.0.0",
  scheme: SLUG,
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: OAT,
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    usesAppleSignIn: true,
    associatedDomains: UNIVERSAL_LINK_DOMAIN ? [`applinks:${UNIVERSAL_LINK_DOMAIN}`] : undefined,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  plugins: [
    "expo-router",
    "expo-apple-authentication",
    [
      "expo-image-picker",
      {
        photosPermission: "So you can add a photo for the family to see.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    [
      "expo-splash-screen",
      {
        // Plain oat, nothing on it.
        backgroundColor: OAT,
        dark: { backgroundColor: OAT_DARK },
      },
    ],
    [
      "expo-build-properties",
      {
        ios: { deploymentTarget: "17.0" },
      },
    ],
  ],
  extra: {
    universalLinkDomain: UNIVERSAL_LINK_DOMAIN,
    // Filled in by `eas init`. Push tokens need it.
    eas: { projectId: "6db1f391-21db-41e6-bc2f-a6746867ef07" },
  },
};

export default config;
