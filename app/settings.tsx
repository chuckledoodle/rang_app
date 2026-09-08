import { useRouter } from "expo-router";

import { FormScreen, Heading } from "@/ui";

// Settings. Built out in the next milestone.
export default function Settings() {
  const router = useRouter();
  return (
    <FormScreen onBack={() => router.back()}>
      <Heading>Settings</Heading>
    </FormScreen>
  );
}
