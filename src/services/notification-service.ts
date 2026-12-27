import Constants from "expo-constants";
import * as Device from "expo-device";
import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  dismissAllNotificationsAsync,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";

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

export type NotificationPermissionState = "granted" | "denied" | "undetermined";

export interface NotificationPermissionInfo {
  status: NotificationPermissionState;
  granted: boolean;
  canAskAgain: boolean;
}

export interface PushRegistrationResult {
  token: string | null;
  isPhysicalDevice: boolean;
  projectId?: string;
  error?: string;
}

export interface PushDispatchResult {
  ok: boolean;
  status: number;
  response?: unknown;
  error?: string;
}

export interface NotificationRouteTarget {
  pathname: "/home" | "/push" | "/explore";
  params?: Record<string, string>;
}

export interface HomeNotificationIntent {
  tab?: string;
  batchCode?: string;
  nonce: string;
}

type HomeIntentListener = (intent: HomeNotificationIntent) => void;
const homeIntentListeners = new Set<HomeIntentListener>();
let pendingHomeIntent: HomeNotificationIntent | null = null;
let androidChannelUnavailable = false;

export function emitHomeNotificationIntent(
  params?: Record<string, string>
): void {
  const intent: HomeNotificationIntent = {
    tab: params?.tab,
    batchCode: params?.batchCode,
    nonce: String(Date.now()),
  };
  if (homeIntentListeners.size > 0) {
    pendingHomeIntent = null;
    homeIntentListeners.forEach((listener) => listener(intent));
  } else {
    pendingHomeIntent = intent;
  }
}

export function subscribeHomeNotificationIntent(
  listener: HomeIntentListener
): () => void {
  homeIntentListeners.add(listener);
  if (pendingHomeIntent) {
    const next = pendingHomeIntent;
    pendingHomeIntent = null;
    listener(next);
  }
  return () => {
    homeIntentListeners.delete(listener);
  };
}

export type NotificationPresetId =
  | "beranda"
  | "batch"
  | "pesanan"
  | "profil"
  | "push";

export const NOTIFICATION_ROUTE_PRESETS: readonly {
  id: NotificationPresetId;
  label: string;
}[] = [
  { id: "beranda", label: "Beranda" },
  { id: "batch", label: "Batch" },
  { id: "pesanan", label: "Pesanan" },
  { id: "profil", label: "Profil" },
  { id: "push", label: "Halaman Push" },
];

export function buildNotificationPresetPayload(
  preset: NotificationPresetId
): Record<string, string> {
  if (preset === "push") {
    return { screen: "/push", orderId: "JK-DEMO-01" };
  }
  return { screen: "/home", tab: preset };
}

export function parseClockTime(
  hourText: string,
  minuteText: string
): { hour: number; minute: number; formatted: string } | null {
  const hTrim = hourText.trim();
  const mTrim = minuteText.trim();
  if (!/^\d{1,2}$/.test(hTrim) || !/^\d{1,2}$/.test(mTrim)) {
    return null;
  }
  const hour = Number(hTrim);
  const minute = Number(mTrim);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return {
    hour,
    minute,
    formatted: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

export function getDelayMsUntilTime(
  hour: number,
  minute: number,
  now: Date = new Date()
): number {
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime() - now.getTime();
}

const ALLOWED_SCREENS = new Set(["/home", "/push", "/explore"]);
const TAB_SHORTHAND_MAP: Record<string, string> = {
  "/beranda": "beranda",
  "/batch": "batch",
  "/pesanan": "pesanan",
  "/profil": "profil",
};

export async function setupAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || androidChannelUnavailable) return;

  try {
    await setNotificationChannelAsync("default", {
      name: "Jejak Kopi Notifikasi",
      importance: AndroidImportance.MAX,
    });
  } catch (err) {
    androidChannelUnavailable = true;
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

export async function sendInstantNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const permission = await getNotificationPermissionStatus();
  if (!permission.granted) {
    return null;
  }

  await setupAndroidNotificationChannel();
  return scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: true,
    },
    trigger: null,
  });
}

export async function scheduleReminderNotification(
  title: string,
  body: string,
  delaySeconds: number = 5,
  data?: Record<string, unknown>
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const permission = await getNotificationPermissionStatus();
  if (!permission.granted) {
    return null;
  }

  await setupAndroidNotificationChannel();
  return scheduleNotificationAsync({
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
}

export async function scheduleDailyNotification(
  title: string,
  body: string,
  hour: number,
  minute: number,
  data?: Record<string, unknown>
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const permission = await getNotificationPermissionStatus();
  if (!permission.granted) {
    return null;
  }

  await setupAndroidNotificationChannel();
  return scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: true,
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

export async function cancelSpecificNotification(
  notificationId: string
): Promise<void> {
  if (Platform.OS === "web") return;
  await cancelScheduledNotificationAsync(notificationId);
}

export async function clearAllNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  await cancelAllScheduledNotificationsAsync();
  await dismissAllNotificationsAsync();
}

export function getEasProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId
  );
}

export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  if (Platform.OS === "web") {
    return {
      token: null,
      isPhysicalDevice: false,
      error: "Remote Push Notification tidak tersedia di platform Web.",
    };
  }

  if (!Device.isDevice) {
    return {
      token: null,
      isPhysicalDevice: false,
      error:
        "Harus menggunakan perangkat fisik untuk Remote Push Notification. Emulator/Simulator tidak menghasilkan ExponentPushToken.",
    };
  }

  await setupAndroidNotificationChannel();

  let permission = await getNotificationPermissionStatus();
  if (!permission.granted) {
    permission = await requestNotificationPermission();
  }

  if (!permission.granted) {
    return {
      token: null,
      isPhysicalDevice: true,
      error:
        "Izin notifikasi ditolak. Aktifkan izin notifikasi terlebih dahulu untuk mendaftarkan Push Token.",
    };
  }

  const projectId = getEasProjectId();

  try {
    const pushTokenData = await getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    return {
      token: pushTokenData.data,
      isPhysicalDevice: true,
      projectId,
    };
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    const hint = !projectId
      ? " (extra.eas.projectId belum diset di app.json; jalankan `npx eas-cli@latest init` dan gunakan Development Build untuk FCM v1 Android)"
      : "";
    return {
      token: null,
      isPhysicalDevice: true,
      projectId,
      error: `${rawMessage}${hint}`,
    };
  }
}

export async function sendExpoPushTestMessage(
  expoPushToken: string,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<PushDispatchResult> {
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: expoPushToken,
        title,
        body,
        sound: "default",
        data: data ?? {},
      }),
    });

    const json = await res.json().catch(() => null);
    return {
      ok: res.ok,
      status: res.status,
      response: json,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function resolveNotificationRoute(
  rawData?: Record<string, unknown>
): NotificationRouteTarget {
  let data: Record<string, unknown> = rawData ?? {};
  if (typeof data.dataString === "string") {
    try {
      const parsed = JSON.parse(data.dataString);
      if (parsed && typeof parsed === "object") {
        data = { ...(parsed as Record<string, unknown>), ...data };
      }
    } catch {
      // ignore invalid JSON in dataString
    }
  }

  const rawScreen =
    typeof data.screen === "string" ? data.screen.trim().toLowerCase() : "";
  const normalizedScreen = rawScreen
    ? rawScreen.startsWith("/")
      ? rawScreen
      : `/${rawScreen}`
    : "";

  const shorthandTab = TAB_SHORTHAND_MAP[normalizedScreen];
  const pathname: NotificationRouteTarget["pathname"] = shorthandTab
    ? "/home"
    : ALLOWED_SCREENS.has(normalizedScreen)
      ? (normalizedScreen as NotificationRouteTarget["pathname"])
      : "/home";

  const params: Record<string, string> = {};
  if (typeof data.tab === "string" && data.tab.trim()) {
    params.tab = data.tab.trim().toLowerCase();
  } else if (shorthandTab) {
    params.tab = shorthandTab;
  }
  if (typeof data.batchCode === "string" && data.batchCode.trim()) {
    params.batchCode = data.batchCode.trim();
  }
  if (typeof data.orderId === "string" && data.orderId.trim()) {
    params.orderId = data.orderId.trim();
  }

  return Object.keys(params).length > 0 ? { pathname, params } : { pathname };
}
