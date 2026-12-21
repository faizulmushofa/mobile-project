import {
  buildNotificationPresetPayload,
  getDelayMsUntilTime,
  getEasProjectId,
  NOTIFICATION_ROUTE_PRESETS,
  NotificationPresetId,
  parseClockTime,
  registerForPushNotificationsAsync,
  sendExpoPushTestMessage,
} from "@/services/notification-service";
import { styles } from "@/styles/push.styles";
import { MaterialIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Device from "expo-device";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function getDefaultNextMinute(): { hour: string; minute: string } {
  const next = new Date(Date.now() + 60_000);
  return {
    hour: String(next.getHours()).padStart(2, "0"),
    minute: String(next.getMinutes()).padStart(2, "0"),
  };
}

export default function PushScreen() {
  const params = useLocalSearchParams<{
    orderId?: string;
    batchCode?: string;
  }>();
  const initialTime = getDefaultNextMinute();

  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    "Belum terdaftar. Tekan tombol di bawah untuk mengambil ExponentPushToken."
  );
  const [registering, setRegistering] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const [title, setTitle] = useState<string>("Update Batch Jejak Kopi");
  const [body, setBody] = useState<string>(
    "Batch kopi baru telah terverifikasi. Ketuk untuk membuka detail."
  );
  const [targetPreset, setTargetPreset] =
    useState<NotificationPresetId>("batch");
  const [remoteHour, setRemoteHour] = useState<string>(initialTime.hour);
  const [remoteMinute, setRemoteMinute] = useState<string>(initialTime.minute);
  const [scheduledTargetTime, setScheduledTargetTime] = useState<string | null>(
    null
  );
  const remoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const projectId = getEasProjectId();

  useEffect(() => {
    return () => {
      if (remoteTimerRef.current) {
        clearTimeout(remoteTimerRef.current);
      }
    };
  }, []);

  const handleRegisterToken = async () => {
    setRegistering(true);
    setCopied(false);
    try {
      const result = await registerForPushNotificationsAsync();
      if (result.token) {
        setExpoPushToken(result.token);
        setStatusMessage("Berhasil terdaftar ke Expo Push Service.");
      } else {
        setExpoPushToken(null);
        setStatusMessage(
          result.error || "Gagal mendapatkan ExponentPushToken."
        );
      }
    } finally {
      setRegistering(false);
    }
  };

  const handleCopyToken = async () => {
    if (!expoPushToken) return;
    await Clipboard.setStringAsync(expoPushToken);
    setCopied(true);
    Alert.alert(
      "Token Disalin",
      "Tempelkan ExponentPushToken di https://expo.dev/notifications untuk menguji push jarak jauh."
    );
  };

  const buildPayloadData = (scheduledTime?: string): Record<string, string> => {
    const base = buildNotificationPresetPayload(targetPreset);
    return scheduledTime ? { ...base, scheduledTime } : base;
  };

  const dispatchRemotePush = async (scheduledTime?: string) => {
    if (!expoPushToken) return;
    setSending(true);
    try {
      const result = await sendExpoPushTestMessage(
        expoPushToken,
        title.trim() || "Jejak Kopi Push",
        body.trim() || "Notifikasi uji dari Expo Push API.",
        buildPayloadData(scheduledTime)
      );
      if (result.ok) {
        Alert.alert(
          "Push Terkirim",
          scheduledTime
            ? `Remote push terjadwal (${scheduledTime}) berhasil dikirim ke Expo Push Server.`
            : "Permintaan HTTP POST ke Expo Push Server berhasil dikirim."
        );
      } else {
        Alert.alert(
          "Gagal Mengirim Push",
          result.error || "Terjadi kesalahan saat menghubungi Expo Push API."
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendHttpPush = async () => {
    if (!expoPushToken) {
      Alert.alert(
        "Token Belum Tersedia",
        "Daftar ExponentPushToken terlebih dahulu sebelum mengirim uji push."
      );
      return;
    }
    const parsed = parseClockTime(remoteHour, remoteMinute);
    await dispatchRemotePush(parsed?.formatted);
  };

  const handleCancelScheduledPush = () => {
    if (remoteTimerRef.current) {
      clearTimeout(remoteTimerRef.current);
      remoteTimerRef.current = null;
    }
    setScheduledTargetTime(null);
  };

  const handleScheduleHttpPush = () => {
    if (!expoPushToken) {
      Alert.alert(
        "Token Belum Tersedia",
        "Daftar ExponentPushToken terlebih dahulu sebelum menjadwalkan push."
      );
      return;
    }

    const parsed = parseClockTime(remoteHour, remoteMinute);
    if (!parsed) {
      Alert.alert(
        "Format Waktu Tidak Valid",
        "Masukkan jam 0–23 dan menit 0–59."
      );
      return;
    }

    handleCancelScheduledPush();
    const delayMs = getDelayMsUntilTime(parsed.hour, parsed.minute);
    const delaySec = Math.max(1, Math.round(delayMs / 1000));

    // shortcut: client-side timer fires HTTP POST while this screen stays open; move to backend cron/Supabase Edge Function for server-side scheduling when app is closed.
    setScheduledTargetTime(parsed.formatted);
    remoteTimerRef.current = setTimeout(() => {
      remoteTimerRef.current = null;
      setScheduledTargetTime(null);
      void dispatchRemotePush(parsed.formatted);
    }, delayMs);

    Alert.alert(
      "Remote Push Dijadwalkan",
      `Push akan dikirim otomatis pada pukul ${parsed.formatted} (~${delaySec} detik lagi). Biarkan layar ini terbuka sampai waktu kirim tiba.`
    );
  };

  const parsedRemoteTime = parseClockTime(remoteHour, remoteMinute);

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <MaterialIcons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerSubtitle}>Modul 6 • Remote Push</Text>
          <Text style={styles.headerTitle}>Token &amp; Pengujian Push</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {(params.orderId || params.batchCode) && (
          <View style={styles.deepLinkBanner}>
            <MaterialIcons name="bolt" size={18} color="#15803d" />
            <Text style={styles.deepLinkText}>
              Dibuka dari payload notifikasi:{" "}
              {params.orderId ? `orderId=${params.orderId}` : ""}{" "}
              {params.batchCode ? `batchCode=${params.batchCode}` : ""}
            </Text>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Pendaftaran ExponentPushToken</Text>
            <View
              style={[
                styles.badge,
                expoPushToken ? styles.badgeSuccess : styles.badgePending,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  expoPushToken
                    ? styles.badgeTextSuccess
                    : styles.badgeTextPending,
                ]}
              >
                {expoPushToken ? "Terdaftar" : "Belum Aktif"}
              </Text>
            </View>
          </View>

          <View style={styles.metaBox}>
            <Text style={styles.metaLine}>
              Perangkat: {Device.modelName ?? "Unknown"} (
              {Device.isDevice ? "Fisik" : "Emulator"})
            </Text>
            <Text style={styles.metaLine}>
              EAS projectId: {projectId ?? "Belum diset di app.json"}
            </Text>
          </View>

          <Text style={styles.statusText}>{statusMessage}</Text>

          {expoPushToken && (
            <View style={styles.tokenBox}>
              <Text style={styles.tokenLabel}>EXPONENT PUSH TOKEN</Text>
              <Text selectable style={styles.tokenValue}>
                {expoPushToken}
              </Text>
            </View>
          )}

          <View style={styles.actionStack}>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleRegisterToken}
              disabled={registering}
              activeOpacity={0.85}
            >
              {registering ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <MaterialIcons name="vpn-key" size={18} color="#ffffff" />
              )}
              <Text style={styles.primaryButtonText}>
                {registering ? "Mendaftarkan..." : "Daftar / Ambil Push Token"}
              </Text>
            </TouchableOpacity>

            {expoPushToken && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={handleCopyToken}
                activeOpacity={0.85}
              >
                <MaterialIcons
                  name={copied ? "check" : "content-copy"}
                  size={18}
                  color="#1d4ed8"
                />
                <Text style={styles.secondaryButtonText}>
                  {copied ? "Token Disalin!" : "Salin Token ke Clipboard"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Uji HTTP Push (Expo Push API)</Text>
          <Text style={styles.helperText}>
            Mengirim POST ke exp.host/--/api/v2/push/send dengan payload JSON
            dan pilihan jam kirim.
          </Text>

          <Text style={styles.inputLabel}>Judul Notifikasi</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Judul notifikasi"
            placeholderTextColor="#94a3b8"
          />

          <Text style={styles.inputLabel}>Isi Pesan</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={body}
            onChangeText={setBody}
            placeholder="Isi pesan push"
            placeholderTextColor="#94a3b8"
            multiline
          />

          <Text style={styles.inputLabel}>Atur Jam Kirim (HH : MM)</Text>
          <View style={styles.timeRow}>
            <TextInput
              style={styles.timeInput}
              value={remoteHour}
              onChangeText={(v) =>
                setRemoteHour(v.replace(/[^0-9]/g, "").slice(0, 2))
              }
              keyboardType="number-pad"
              maxLength={2}
              placeholder="08"
              placeholderTextColor="#94a3b8"
            />
            <Text style={styles.timeSeparator}>:</Text>
            <TextInput
              style={styles.timeInput}
              value={remoteMinute}
              onChangeText={(v) =>
                setRemoteMinute(v.replace(/[^0-9]/g, "").slice(0, 2))
              }
              keyboardType="number-pad"
              maxLength={2}
              placeholder="00"
              placeholderTextColor="#94a3b8"
            />
          </View>

          <Text style={styles.inputLabel}>
            Target Rute Payload (data.screen &amp; tab)
          </Text>
          <View style={styles.presetRow}>
            {NOTIFICATION_ROUTE_PRESETS.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.presetChip,
                  targetPreset === item.id && styles.presetChipActive,
                ]}
                onPress={() => setTargetPreset(item.id)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    targetPreset === item.id && styles.presetChipTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.payloadPreview}>
            <Text style={styles.payloadPreviewText}>
              Payload: {JSON.stringify(buildPayloadData(parsedRemoteTime?.formatted))}
            </Text>
          </View>

          {scheduledTargetTime && (
            <View style={styles.scheduledBanner}>
              <Text style={styles.scheduledBannerText}>
                Menunggu kirim otomatis pukul {scheduledTargetTime}
              </Text>
              <TouchableOpacity onPress={handleCancelScheduledPush}>
                <Text style={styles.cancelScheduleText}>Batal</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.actionStack}>
            <TouchableOpacity
              style={[
                styles.primaryButton,
                (!expoPushToken || sending) && styles.disabledButton,
              ]}
              onPress={handleSendHttpPush}
              disabled={!expoPushToken || sending}
              activeOpacity={0.85}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <MaterialIcons name="send" size={18} color="#ffffff" />
              )}
              <Text style={styles.primaryButtonText}>
                {sending ? "Mengirim..." : "Kirim Push Sekarang"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.secondaryButton,
                (!expoPushToken || sending) && styles.disabledButton,
              ]}
              onPress={handleScheduleHttpPush}
              disabled={!expoPushToken || sending}
              activeOpacity={0.85}
            >
              <MaterialIcons name="schedule-send" size={18} color="#1d4ed8" />
              <Text style={styles.secondaryButtonText}>
                Jadwalkan Push ({parsedRemoteTime?.formatted ?? "--:--"})
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
