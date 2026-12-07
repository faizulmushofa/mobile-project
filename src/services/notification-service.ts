/* ==========================================================================
 * TABLE OF CONTENTS - src/services/notification-service.ts
 * 1.1 IMPORTS SECTION
 * 1.2 FOREGROUND NOTIFICATION HANDLER SECTION
 * 1.3 TYPES SECTION
 * 1.4 ANDROID CHANNEL & PERMISSION SECTION
 * 1.5 SEND & SCHEDULE NOTIFICATION SECTION
 * ========================================================================== */

// 1.1 IMPORTS SECTION
import {
  AndroidImportance,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";

// 1.2 FOREGROUND NOTIFICATION HANDLER SECTION
if (Platform.OS !== "web") {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// 1.3 TYPES SECTION
export type NotificationPermissionState = "granted" | "denied" | "undetermined";

export interface NotificationPermissionInfo {
  status: NotificationPermissionState;
  granted: boolean;
  canAskAgain: boolean;
}

// 1.4 ANDROID CHANNEL & PERMISSION SECTION
export async function setupAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  try {
    await setNotificationChannelAsync("default", {
      name: "Jejak Kopi Notifikasi",
      importance: AndroidImportance.MAX,
    });
  } catch (err) {
    console.warn("[NotificationService] Channel fallback:", err);
  }
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionInfo> {
  if (Platform.OS === "web") {
    return { status: "denied", granted: false, canAskAgain: false };
  }

  await setupAndroidNotificationChannel();

  const settings = await getPermissionsAsync();
  const normalizedStatus: NotificationPermissionState = settings.granted
    ? "granted"
    : (settings.status as NotificationPermissionState);

  return {
    status: normalizedStatus,
    granted: settings.granted,
    canAskAgain: settings.canAskAgain,
  };
}

export async function requestNotificationPermission(): Promise<NotificationPermissionInfo> {
  if (Platform.OS === "web") {
    return { status: "denied", granted: false, canAskAgain: false };
  }

  await setupAndroidNotificationChannel();

  const settings = await requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });
  return {
    status: settings.status as NotificationPermissionState,
    granted: settings.granted,
    canAskAgain: settings.canAskAgain,
  };
}

// 1.5 SEND & SCHEDULE NOTIFICATION SECTION
export async function sendInstantNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const permission = await getNotificationPermissionStatus();
  if (!permission.granted) {
    return false;
  }

  await setupAndroidNotificationChannel();
  await scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: true,
    },
    trigger: null,
  });

  return true;
}

export async function scheduleReminderNotification(
  title: string,
  body: string,
  delaySeconds: number = 5,
  data?: Record<string, unknown>
): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const permission = await getNotificationPermissionStatus();
  if (!permission.granted) {
    return false;
  }

  await setupAndroidNotificationChannel();
  await scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: true,
    },
    trigger: {
      type: SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: delaySeconds,
    },
  });

  return true;
}
