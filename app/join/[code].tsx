import { Redirect, useLocalSearchParams } from "expo-router";

// Universal link target: https://<domain>/join/<CODE>. Only the code travels
// in the URL; the phone number is still typed on the join screen.
export default function JoinWithCode() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: "/join", params: { code } }} />;
}
