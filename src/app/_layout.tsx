import {
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  NotificationResponse,
  useLastNotificationResponse,
} from "expo-notifications";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useRef } from "react";
import { ActivityIndicator, Platform, StyleSheet, useColorScheme, View } from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { ToastProvider } from "@/components/custom-toast";
import { AuthProvider, useAuth } from "@/context/auth-context";
import {
  emitHomeNotificationIntent,
  NotificationRouteTarget,
  resolveNotificationRoute,
} from "@/services/notification-service";

SplashScreen.preventAutoHideAsync();

function withNotificationNonce(
  target: NotificationRouteTarget
): NotificationRouteTarget {
  return {
    pathname: target.pathname,
    params: {
      ...(target.params ?? {}),
      _notifTs: String(Date.now()),
    },
  };
}

function NativeNotificationObserver({
  onResponse,
}: {
  onResponse: (response: NotificationResponse) => void;
}) {
  const lastNotificationResponse = useLastNotificationResponse();

  useEffect(() => {
    if (!lastNotificationResponse) return;
    onResponse(lastNotificationResponse);
  }, [lastNotificationResponse, onResponse]);

  return null;
}

function NavigationGuard() {
  const { session, initializing } = useAuth();
  const segments = useSegments();
  const pendingRouteRef = useRef<NotificationRouteTarget | null>(null);
  const lastHandledResponseRef = useRef<string | null>(null);
  const sessionRef = useRef(session);
  const initializingRef = useRef(initializing);
  const currentSegmentRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    sessionRef.current = session;
    initializingRef.current = initializing;
    currentSegmentRef.current = segments[0] as string | undefined;
  }, [session, initializing, segments]);

  const navigateToNotificationTarget = useCallback(
    (target: NotificationRouteTarget, isFromAuthScreen: boolean = false) => {
      const targetWithNonce = withNotificationNonce(target);
      console.log("[Notifications] Navigating to:", targetWithNonce);

      if (targetWithNonce.pathname === "/home") {
        emitHomeNotificationIntent(targetWithNonce.params);
      }

      if (isFromAuthScreen) {
        if (targetWithNonce.pathname === "/home") {
          router.replace(targetWithNonce);
        } else {
          router.replace("/home");
          setTimeout(() => {
            router.push(targetWithNonce);
          }, 50);
        }
        return;
      }

      if (
        targetWithNonce.pathname === "/home" &&
        currentSegmentRef.current === "home"
      ) {
        return;
      }

      router.navigate(targetWithNonce);
    },
    []
  );

  const handleNotificationResponse = useCallback(
    (response: NotificationResponse) => {
      const responseKey = `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
      if (lastHandledResponseRef.current === responseKey) {
        return;
      }
      lastHandledResponseRef.current = responseKey;

      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      console.log("[Notifications] Response tapped payload:", data);

      const target = resolveNotificationRoute(data);
      try {
        clearLastNotificationResponse();
      } catch {
        // ignore if unsupported in current client runtime
      }

      if (initializingRef.current || !sessionRef.current) {
        pendingRouteRef.current = target;
        return;
      }

      setTimeout(() => {
        navigateToNotificationTarget(target, false);
      }, 50);
    },
    [navigateToNotificationTarget]
  );

  useEffect(() => {
    if (Platform.OS === "web") return;

    // Foreground: notifikasi tiba saat aplikasi sedang dibuka
    const receivedSub = addNotificationReceivedListener((notification) => {
      console.log(
        "[Notifications] Foreground received:",
        notification.request.content.title,
        notification.request.content.data
      );
    });

    // Background / tray tap: pengguna mengetuk notifikasi dari tray sistem
    const responseSub = addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response);
    });

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [handleNotificationResponse]);

  useEffect(() => {
    if (initializing) return;

    const currentSegment = segments[0] as string | undefined;
    const isAtAuthScreen = !currentSegment || currentSegment === "register";

    if (!session && !isAtAuthScreen) {
      router.replace("/");
    } else if (session && isAtAuthScreen) {
      if (pendingRouteRef.current) {
        const target = pendingRouteRef.current;
        pendingRouteRef.current = null;
        navigateToNotificationTarget(target, true);
      } else {
        router.replace("/home");
      }
    } else if (session && pendingRouteRef.current) {
      const target = pendingRouteRef.current;
      pendingRouteRef.current = null;
      navigateToNotificationTarget(target, false);
    }
  }, [session, initializing, segments, navigateToNotificationTarget]);

  return (
    <>
      {Platform.OS !== "web" && (
        <NativeNotificationObserver onResponse={handleNotificationResponse} />
      )}
      {initializing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#111111" />
        </View>
      ) : (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="register" />
          <Stack.Screen name="home" />
          <Stack.Screen name="batch-detail" />
          <Stack.Screen name="push" />
          <Stack.Screen name="explore" />
          <Stack.Screen name="users" />
        </Stack>
      )}
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <ToastProvider>
        <AuthProvider>
          <NavigationGuard />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F2F2F0",
  },
});
