import { Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { AuthScreen } from "../auth/AuthScreen";

/** No verified session → login/register screen; a verified session → the existing app (team plan F3). */
function AuthGate() {
  const { status } = useAuth();
  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F7F7F5" }}>
        <ActivityIndicator accessibilityLabel="Loading" color="#191919" />
      </View>
    );
  }
  if (status === "signedIn" || status === "mockPreview") {
    return (
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
      </Stack>
    );
  }
  return <AuthScreen />;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
