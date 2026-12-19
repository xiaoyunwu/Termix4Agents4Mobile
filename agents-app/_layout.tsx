import { useEffect } from "react";
import { Stack } from "expo-router";
import {
  allowScreenCaptureAsync,
  preventScreenCaptureAsync,
} from "expo-screen-capture";
import { AppProvider, useAppContext } from "@/contexts/AppContext";
import { TerminalSessionsProvider } from "@/contexts/TerminalSessionsContext";
import { TerminalCustomizationProvider } from "@/contexts/TerminalCustomizationContext";
import { KeyboardProvider } from "@/contexts/KeyboardContext";
import { KeyPrefsProvider } from "@/features/terminal/keys/KeyPrefsContext";
import {
  ThemeProvider,
  useTheme,
  useThemeColor,
} from "@/contexts/ThemeContext";
import { AppLockProvider, useAppLock } from "@/contexts/AppLockContext";
import { LockScreen } from "@/components/LockScreen";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Toaster } from "@/ui/Toast";
import { ConfirmProvider } from "@/ui/Confirm";
import { useReduceMotion } from "@/ui/motion";
import { SudoPromptHost } from "@/screens/exec/SudoPromptHost";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { WindowSizeRoot } from "@/utils/window-class";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { FONT_MAP, MONO_FONT, MONO_FONT_BOLD } from "@/constants/fonts";
import "../global.css";
import UpdateRequired from "@/screens/authentication/UpdateRequired";
import { loadUiPrefs } from "@/core/ui-prefs";
import { features } from "@/core/features/registry";
import { terminalFeature } from "@/features/terminal/register";
import { tailscaleFeature } from "@/features/tailscale/register";
import { markStartup } from "@/core/perf/marks";
import { t } from "@/i18n";

features.register(terminalFeature);
features.register(tailscaleFeature);
markStartup("bundle");

// The native splash stays up until the first screen is ready, instead of a
// blank view and then a spinner.
SplashScreen.preventAutoHideAsync().catch(() => {});
const SPLASH_MAX_MS = 3000;

function RootLayoutContent() {
  const { showUpdateScreen, isLoading, setIsLoading } = useAppContext();
  const accent = useThemeColor()("accent-brand");
  const lock = useAppLock();
  const still = useReduceMotion();
  // While a full screen layer is up, screen readers must not reach what is under it.
  const covered = lock.covered;
  useEffect(() => {
    if (isLoading) return;
    markStartup("ready");
    SplashScreen.hideAsync().catch(() => {});
  }, [isLoading]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={accent} />
        <Text
          className="mt-4 text-base text-foreground"
          style={{ fontFamily: MONO_FONT }}
        >
          {t("app.layout.initializing")}
        </Text>
        <TouchableOpacity
          onPress={() => setIsLoading(false)}
          className="mt-6 border border-border bg-card px-6 py-3"
        >
          <Text
            className="text-foreground"
            style={{ fontFamily: MONO_FONT_BOLD }}
          >
            {t("app.layout.cancel")}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (showUpdateScreen) return <UpdateRequired />;

  return (
    <View className="flex-1 bg-background">
      <View
        className="flex-1"
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            animation: still ? "none" : undefined,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
        </Stack>
      </View>
      <AppLockGate />
    </View>
  );
}

function AppLockGate() {
  const { enabled, locked, covered, hideInSwitcher } = useAppLock();
  // Android hides the recents thumbnail with the secure flag; iOS uses the cover below.
  // Both work with App Lock off.
  const secure = hideInSwitcher && Platform.OS === "android";
  useEffect(() => {
    if (!secure) return;
    preventScreenCaptureAsync("termix-lock").catch(() => {});
    return () => {
      allowScreenCaptureAsync("termix-lock").catch(() => {});
    };
  }, [secure]);
  if (enabled && locked) return <LockScreen />;
  if (covered)
    return (
      <View
        className="absolute inset-0 z-50 bg-background"
        accessibilityViewIsModal
      />
    );
  return null;
}

function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? "light" : "dark"} />;
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts(FONT_MAP);
  // A font that fails to load falls back to the system font.
  const fontsLoaded = loaded || !!fontError;
  useEffect(() => {
    loadUiPrefs().catch(() => {});
    // A slow start shows the loading screen, which has a Cancel button.
    const timer = setTimeout(
      () => SplashScreen.hideAsync().catch(() => {}),
      SPLASH_MAX_MS,
    );
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (fontsLoaded) markStartup("fonts");
  }, [fontsLoaded]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <WindowSizeRoot>
        <SafeAreaProvider>
          <ThemeProvider>
            <ThemedStatusBar />
            {!fontsLoaded ? (
              <View className="flex-1 bg-background" />
            ) : (
              <AppLockProvider>
                <AppProvider>
                  <TerminalSessionsProvider>
                    <TerminalCustomizationProvider>
                      <KeyboardProvider>
                        <KeyPrefsProvider>
                          <ConfirmProvider>
                            <RootLayoutContent />
                          </ConfirmProvider>
                          <SudoPromptHost />
                          <Toaster />
                        </KeyPrefsProvider>
                      </KeyboardProvider>
                    </TerminalCustomizationProvider>
                  </TerminalSessionsProvider>
                </AppProvider>
              </AppLockProvider>
            )}
          </ThemeProvider>
        </SafeAreaProvider>
      </WindowSizeRoot>
    </GestureHandlerRootView>
  );
}
