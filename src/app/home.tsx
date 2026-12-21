import { useAuth } from "@/hooks/use-auth";
import { fetchAllBatches, verifyBatchCode } from "@/services/batch-service";
import {
  buildNotificationPresetPayload,
  cancelSpecificNotification,
  clearAllNotifications,
  getNotificationPermissionStatus,
  NOTIFICATION_ROUTE_PRESETS,
  NotificationPermissionState,
  NotificationPresetId,
  parseClockTime,
  requestNotificationPermission,
  scheduleDailyNotification,
  scheduleReminderNotification,
  sendInstantNotification,
  subscribeHomeNotificationIntent,
} from "@/services/notification-service";
import { styles } from "@/styles/home.styles";
import { CoffeeBatch } from "@/types/coffee";
import { MaterialIcons } from "@expo/vector-icons";
import {
  BarcodeScanningResult,
  CameraType,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export interface ScannedData {
  type: string;
  data: string;
  timestamp: string;
}

type HomeTab = "beranda" | "batch" | "pesanan" | "profil";

const parseHomeTab = (value?: string): HomeTab | null =>
  value === "beranda" ||
  value === "batch" ||
  value === "pesanan" ||
  value === "profil"
    ? value
    : null;

export default function HomeScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<HomeTab>(
    () => parseHomeTab(params.tab) ?? "beranda"
  );
  const { logout, user } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [facing, setFacing] = useState<CameraType>("back");
  const [scanned, setScanned] = useState<boolean>(false);
  const [scannedResult, setScannedResult] = useState<ScannedData | null>(null);
  const [enableTorch, setEnableTorch] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verifiedBatch, setVerifiedBatch] = useState<CoffeeBatch | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [showVerificationModal, setShowVerificationModal] = useState<boolean>(false);
  const [batches, setBatches] = useState<CoffeeBatch[]>([]);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [notifStatus, setNotifStatus] =
    useState<NotificationPermissionState>("undetermined");
  const [notifCanAskAgain, setNotifCanAskAgain] = useState<boolean>(true);
  const [notifLoading, setNotifLoading] = useState<boolean>(false);
  const [lastNotificationId, setLastNotificationId] = useState<string | null>(
    null
  );
  const [dailyHour, setDailyHour] = useState<string>("08");
  const [dailyMinute, setDailyMinute] = useState<string>("00");
  const [localRoutePreset, setLocalRoutePreset] =
    useState<NotificationPresetId>("batch");
  const handledBatchParamRef = useRef<string | null>(null);

  useEffect(() => {
    return subscribeHomeNotificationIntent((intent) => {
      const nextTab = parseHomeTab(intent.tab);
      if (nextTab) {
        if (nextTab === "batch") {
          setBatchLoading(true);
        }
        setActiveTab(nextTab);
      }

      if (intent.batchCode) {
        const batchKey = `${intent.nonce}:${intent.batchCode}`;
        if (batchKey !== handledBatchParamRef.current) {
          handledBatchParamRef.current = batchKey;
          verifyBatchCode(intent.batchCode)
            .then((batchData) => {
              setVerifiedBatch(batchData);
              setVerificationError(null);
              setShowVerificationModal(true);
            })
            .catch((error: Error) => {
              setVerifiedBatch(null);
              setVerificationError(
                error.message ||
                  "Kode barcode tidak terdaftar di sistem Jejak Kopi."
              );
              setShowVerificationModal(true);
            });
        }
      }
    });
  }, []);

  useEffect(() => {
    let isMounted = true;
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;

    const syncNotifPermission = () => {
      getNotificationPermissionStatus()
        .then((info) => {
          if (isMounted) {
            setNotifStatus(info.status);
            setNotifCanAskAgain(info.canAskAgain);
          }
        })
        .catch(() => {});
    };

    syncNotifPermission();

    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextAppState) => {
        if (nextAppState === "active") {
          syncNotifPermission();
          if (resumeTimer) clearTimeout(resumeTimer);
          resumeTimer = setTimeout(() => {
            syncNotifPermission();
          }, 400);
        }
      }
    );

    return () => {
      isMounted = false;
      if (resumeTimer) clearTimeout(resumeTimer);
      appStateSubscription.remove();
    };
  }, [activeTab]);

  useEffect(() => {
    let isMounted = true;
    if (activeTab === "batch") {
      fetchAllBatches()
        .then((data) => {
          if (isMounted) {
            setBatches(data);
            setBatchLoading(false);
          }
        })
        .catch(() => {
          if (isMounted) {
            setBatches([]);
            setBatchLoading(false);
          }
        });
    }
    return () => {
      isMounted = false;
    };
  }, [activeTab]);
  const handleOpenScanner = async () => {
    if (!permission) {
      Alert.alert("Memuat", "Sedang memeriksa izin kamera...");
      return;
    }

    if (permission.granted) {
      setScanned(false);
      setEnableTorch(false);
      setIsCameraOpen(true);
      return;
    }

    try {
      const response = await requestPermission();
      if (response.granted) {
        setScanned(false);
        setEnableTorch(false);
        setIsCameraOpen(true);
      } else {
        if (!response.canAskAgain) {
          Alert.alert(
            "Izin Kamera Ditolak",
            "Akses kamera telah dinonaktifkan. Silakan aktifkan izin kamera melalui Pengaturan perangkat untuk menggunakan fitur pemindai.",
            [
              { text: "Batal", style: "cancel" },
              {
                text: "Buka Pengaturan",
                onPress: () => Linking.openSettings(),
              },
            ]
          );
        } else {
          Alert.alert(
            "Izin Dibutuhkan",
            "Izin kamera diperlukan untuk memindai barcode atau QR code."
          );
        }
      }
    } catch {
      Alert.alert("Error", "Gagal meminta izin akses kamera.");
    }
  };
  const handleCloseCamera = () => {
    setIsCameraOpen(false);
    setEnableTorch(false);
  };

  const handleToggleCameraFacing = () => {
    setFacing((current) => (current === "back" ? "front" : "back"));
  };

  const handleRequestNotifPermission = async () => {
    setNotifLoading(true);
    try {
      const info = await requestNotificationPermission();
      setNotifStatus(info.status);
      setNotifCanAskAgain(info.canAskAgain);

      if (info.granted) {
        try {
          await sendInstantNotification(
            "Notifikasi Jejak Kopi Aktif",
            "Anda akan menerima peringatan hasil verifikasi kopi asli maupun tiruan."
          );
        } catch (notifErr) {
          console.warn("[HomeScreen] Izin aktif, tapi gagal kirim notif sambutan:", notifErr);
        }
      } else if (!info.canAskAgain) {
        Alert.alert(
          "Izin Notifikasi Ditolak",
          "Izin notifikasi telah dinonaktifkan. Silakan aktifkan melalui Pengaturan perangkat Anda.",
          [
            { text: "Batal", style: "cancel" },
            {
              text: "Buka Pengaturan",
              onPress: () => Linking.openSettings(),
            },
          ]
        );
      } else {
        Alert.alert(
          "Izin Dibutuhkan",
          "Aktifkan izin notifikasi agar Jejak Kopi dapat mengirim peringatan keaslian produk."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[HomeScreen] requestNotificationPermission error:", err);
      Alert.alert("Error", `Gagal meminta izin notifikasi: ${msg}`);
    } finally {
      setNotifLoading(false);
    }
  };

  const handleTestInstantNotif = async () => {
    try {
      const notifId = await sendInstantNotification(
        "Tes Notifikasi Jejak Kopi",
        `Ketuk notifikasi ini untuk membuka rute ${localRoutePreset}.`,
        buildNotificationPresetPayload(localRoutePreset)
      );
      if (!notifId) {
        Alert.alert(
          "Notifikasi Belum Aktif",
          "Silakan aktifkan izin notifikasi terlebih dahulu."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Error", `Gagal mengirim notifikasi instan: ${msg}`);
    }
  };

  const handleScheduleReminderNotif = async () => {
    try {
      const notifId = await scheduleReminderNotification(
        "Pengingat Cek Batch Kopi",
        `Ketuk untuk membuka rute ${localRoutePreset} di Jejak Kopi.`,
        5,
        buildNotificationPresetPayload(localRoutePreset)
      );
      if (notifId) {
        setLastNotificationId(notifId);
        Alert.alert(
          "Pengingat Dijadwalkan",
          `Notifikasi akan muncul dalam 5 detik (ID: ${notifId}). Ketuk banner untuk menguji deep linking.`
        );
      } else {
        Alert.alert(
          "Notifikasi Belum Aktif",
          "Silakan aktifkan izin notifikasi terlebih dahulu."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Error", `Gagal menjadwalkan notifikasi: ${msg}`);
    }
  };

  const handleScheduleDailyNotif = async () => {
    const parsedTime = parseClockTime(dailyHour, dailyMinute);
    if (!parsedTime) {
      Alert.alert(
        "Format Waktu Tidak Valid",
        "Masukkan jam 0–23 dan menit 0–59."
      );
      return;
    }

    try {
      const notifId = await scheduleDailyNotification(
        "Pengingat Harian Jejak Kopi",
        `Jadwal ${parsedTime.formatted}: waktunya cek status kopi di Jejak Kopi!`,
        parsedTime.hour,
        parsedTime.minute,
        {
          ...buildNotificationPresetPayload(localRoutePreset),
          scheduledTime: parsedTime.formatted,
        }
      );
      if (notifId) {
        setLastNotificationId(notifId);
        Alert.alert(
          "Alarm Harian Aktif",
          `Pengingat harian dijadwalkan setiap pukul ${parsedTime.formatted} (ID: ${notifId}).`
        );
      } else {
        Alert.alert(
          "Notifikasi Belum Aktif",
          "Silakan aktifkan izin notifikasi terlebih dahulu."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Error", `Gagal menjadwalkan alarm harian: ${msg}`);
    }
  };

  const handleCancelLastNotif = async () => {
    if (!lastNotificationId) return;
    try {
      await cancelSpecificNotification(lastNotificationId);
      setLastNotificationId(null);
      Alert.alert(
        "Jadwal Dibatalkan",
        "Notifikasi terjadwal terakhir berhasil dibatalkan berdasarkan ID."
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Error", `Gagal membatalkan notifikasi: ${msg}`);
    }
  };

  const handleClearAllNotifs = async () => {
    try {
      await clearAllNotifications();
      setLastNotificationId(null);
      Alert.alert(
        "Semua Notifikasi Dibersihkan",
        "Seluruh jadwal notifikasi dan baki sistem telah dibersihkan."
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Error", `Gagal membersihkan notifikasi: ${msg}`);
    }
  };

    const handleRunVerification = (codeToVerify: string) => {
    setIsVerifying(true);

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    setScannedResult({
      type: "QR / Barcode",
      data: codeToVerify,
      timestamp: timeFormatted,
    });

    verifyBatchCode(codeToVerify)
      .then((batchData) => {
        setVerifiedBatch(batchData);
        setVerificationError(null);
        setShowVerificationModal(true);
        void sendInstantNotification(
          "Produk Terverifikasi Asli",
          `${batchData.coffeeName} (${batchData.batchCode}) dari ${batchData.origin} terdaftar resmi.`,
          {
            screen: "/home",
            tab: "batch",
            batchCode: batchData.batchCode,
            status: "AUTHENTIC",
          }
        ).catch(() => {});
      })
      .catch((error: Error) => {
        setVerifiedBatch(null);
        setVerificationError(
          error.message || "Kode barcode tidak terdaftar di sistem Jejak Kopi."
        );
        setShowVerificationModal(true);
        void sendInstantNotification(
          "Peringatan: Produk Tidak Terdaftar",
          `Kode "${codeToVerify}" tidak ditemukan di database Jejak Kopi.`,
          { scannedCode: codeToVerify, status: "UNVERIFIED" }
        ).catch(() => {});
      })
      .finally(() => {
        setIsVerifying(false);
      });
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    setScanned(true);
    setIsCameraOpen(false);
    setEnableTorch(false);

    handleRunVerification(result.data);
  };

  const handleLogout = () => {
    const doLogout = async () => {
      try {
        if (logout) await logout();
      } catch (err) {
        console.warn(err);
      }
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace("/");
    };

    if (Platform.OS === "web") {
      const confirmed = typeof window !== "undefined" ? window.confirm("Apakah Anda yakin ingin keluar?") : true;
      if (confirmed) {
        doLogout();
      }
    } else {
      Alert.alert("Konfirmasi Keluar", "Apakah Anda yakin ingin keluar?", [
        { text: "Batal", style: "cancel" },
        {
          text: "Keluar",
          style: "destructive",
          onPress: doLogout,
        },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image
            source={{
              uri: "https://lh3.googleusercontent.com/aida/AEtjO1Xs4k7Jon22hj0ckqH30nqlbTUYsfm2wqSc9P-OafoOXtF_dvKtlocDQ-3kG2Ook43u99KsKt4IiGTB2ialb2euqHLt9gQ4O9ppxCTR1_-UGPND4Ww_Ly3BKOks8EBiTgVnLadMf3_CaHQ-1x10XExyMCQ4RXpVECi7F4JcJJRrcZlB3DqtHjj68rPqdR6akwimJRoKXzOXKFnBgafaEaj2zgRiYeqGaP7s5hXVVPmDrAY09ciB4XOB8eLa",
            }}
            style={styles.headerLogo}
            contentFit="contain"
          />
          <View style={styles.headerTextContainer}>
            <Text style={styles.headerSubtitle}>Traceability & Verification</Text>
            <Text style={styles.headerTitle}>
              {activeTab === "beranda"
                ? "Jejak Kopi"
                : activeTab === "batch"
                  ? "Batch Kopi"
                  : activeTab === "pesanan"
                    ? "Pesanan"
                    : "Profil Saya"}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.profileAvatar}
          activeOpacity={0.8}
          onPress={handleLogout}
        >
          <MaterialIcons name="person" size={20} color="#ffffff" />
        </TouchableOpacity>
      </View>
      <ScrollView
        contentContainerStyle={styles.mainScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "beranda" && (
          <View>
            <View style={styles.heroCard}>
              <View style={styles.heroIconCircle}>
                <MaterialIcons name="qr-code-scanner" size={40} color="#2563eb" />
              </View>
              <Text style={styles.heroTitle}>Verifikasi Keaslian Kopi</Text>
              <Text style={styles.heroSubtitle}>
                Arahkan kamera ke barcode kemasan untuk memverifikasi asal kebun,
                petani, dan proses sangrai secara real-time.
              </Text>

              <TouchableOpacity
                style={styles.scanTriggerButton}
                activeOpacity={0.85}
                onPress={handleOpenScanner}
              >
                <MaterialIcons name="camera-alt" size={20} color="#ffffff" />
                <Text style={styles.scanTriggerButtonText}>Buka Pemindai Barcode</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeTab === "batch" && (
          <View>
            {batchLoading ? (
              <View style={styles.emptyResultCard}>
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={styles.emptyResultTitle}>Memuat Batch...</Text>
              </View>
            ) : batches.length === 0 ? (
              <View style={styles.emptyResultCard}>
                <View style={styles.emptyResultIconWrapper}>
                  <MaterialIcons name="inventory-2" size={36} color="#94a3b8" />
                </View>
                <Text style={styles.emptyResultTitle}>Belum Ada Batch</Text>
                <Text style={styles.emptyResultText}>
                  Data batch kopi belum tersedia di server.
                </Text>
              </View>
            ) : (
            batches.map((batch) => (
              <View key={batch.id} style={styles.passportCard}>
                <View style={styles.passportHeader}>
                  <View style={styles.passportBatchBadge}>
                    <Text style={styles.passportBatchBadgeText} numberOfLines={1}>
                      {batch.batchCode}
                    </Text>
                  </View>
                  <View style={styles.passportStatusBadge}>
                    <MaterialIcons name="verified" size={13} color="#10b981" />
                    <Text style={styles.passportStatusText} numberOfLines={1}>
                      Terverifikasi
                    </Text>
                  </View>
                </View>
                <Text style={styles.passportCoffeeTitle}>{batch.coffeeName}</Text>
                <View style={styles.passportGrid}>
                  <View style={styles.passportRow}>
                    <View style={styles.passportLabelGroup}>
                      <MaterialIcons name="place" size={15} color="#64748b" />
                      <Text style={styles.passportLabel}>Asal Kebun</Text>
                    </View>
                    <Text style={styles.passportValue}>{batch.origin}</Text>
                  </View>

                  <View style={styles.passportRow}>
                    <View style={styles.passportLabelGroup}>
                      <MaterialIcons name="terrain" size={15} color="#64748b" />
                      <Text style={styles.passportLabel}>Ketinggian</Text>
                    </View>
                    <Text style={styles.passportValue}>{batch.altitude}</Text>
                  </View>

                  <View style={styles.passportRow}>
                    <View style={styles.passportLabelGroup}>
                      <MaterialIcons name="person" size={15} color="#64748b" />
                      <Text style={styles.passportLabel}>Kelompok Tani</Text>
                    </View>
                    <Text style={styles.passportValue}>{batch.farmer}</Text>
                  </View>

                  <View style={styles.passportRow}>
                    <View style={styles.passportLabelGroup}>
                      <MaterialIcons name="science" size={15} color="#64748b" />
                      <Text style={styles.passportLabel}>Proses Olah</Text>
                    </View>
                    <Text style={styles.passportValue}>{batch.processMethod}</Text>
                  </View>

                  <View style={styles.passportRow}>
                    <View style={styles.passportLabelGroup}>
                      <MaterialIcons name="event" size={15} color="#64748b" />
                      <Text style={styles.passportLabel}>Tgl Sangrai</Text>
                    </View>
                    <Text style={styles.passportValue}>{batch.roastDate}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.passportDetailButton}
                  activeOpacity={0.85}
                  onPress={() => handleRunVerification(batch.batchCode)}
                >
                  <MaterialIcons name="security" size={18} color="#ffffff" />
                  <Text style={styles.passportDetailButtonText}>
                    Detail Sertifikasi
                  </Text>
                </TouchableOpacity>
              </View>
            )))}
          </View>
        )}

        {activeTab === "pesanan" && (
          <View style={styles.emptyResultCard}>
            <View style={styles.emptyResultIconWrapper}>
              <MaterialIcons name="local-shipping" size={36} color="#94a3b8" />
            </View>
            <Text style={styles.emptyResultTitle}>Riwayat Pesanan</Text>
            <Text style={styles.emptyResultText}>
              Seluruh pesanan kopi terverifikasi dan status pengiriman Anda akan
              tampil di sini.
            </Text>
          </View>
        )}

        {activeTab === "profil" && (
          <View>
            <View style={styles.resultCard}>
              <View style={styles.resultHeader}>
                <Text style={styles.resultTitle}>Profil Pengguna</Text>
                <View style={styles.typeBadge}>
                  <Text style={styles.typeBadgeText}>Aktif</Text>
                </View>
              </View>
              <View style={styles.resultDataBox}>
                <Text style={styles.resultDataLabel}>Nama Pengguna</Text>
                <Text style={styles.resultDataText}>
                  {user?.user_metadata?.full_name ||
                    user?.email?.split("@")[0] ||
                    "Pengguna Jejak Kopi"}
                </Text>
                <Text style={[styles.resultDataLabel, { marginTop: 10 }]}>Email</Text>
                <Text style={styles.resultDataText}>{user?.email || "-"}</Text>
                {user?.user_metadata?.location ? (
                  <>
                    <Text style={[styles.resultDataLabel, { marginTop: 10 }]}>
                      Asal Wilayah
                    </Text>
                    <Text style={styles.resultDataText}>
                      {user.user_metadata.location}
                    </Text>
                  </>
                ) : null}
                <Text style={[styles.resultDataLabel, { marginTop: 10 }]}>
                  ID Pengguna (Supabase UID)
                </Text>
                <Text
                  style={[
                    styles.resultDataText,
                    { fontSize: 11, color: "#64748b" },
                  ]}
                >
                  {user?.id || "-"}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.rescanButton, { backgroundColor: "#ef4444" }]}
                onPress={handleLogout}
                activeOpacity={0.85}
              >
                <MaterialIcons name="logout" size={18} color="#ffffff" />
                <Text style={styles.rescanButtonText}>Keluar Akun</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.notifCard}>
              <View style={styles.notifHeader}>
                <Text style={styles.notifTitle}>Pengaturan Notifikasi</Text>
                <View
                  style={[
                    styles.notifBadge,
                    notifStatus === "granted"
                      ? styles.notifBadgeGranted
                      : notifStatus === "denied"
                        ? styles.notifBadgeDenied
                        : styles.notifBadgeUndetermined,
                  ]}
                >
                  <Text
                    style={[
                      styles.notifBadgeText,
                      notifStatus === "granted"
                        ? styles.notifBadgeTextGranted
                        : notifStatus === "denied"
                          ? styles.notifBadgeTextDenied
                          : styles.notifBadgeTextUndetermined,
                    ]}
                  >
                    {notifStatus === "granted"
                      ? "Aktif"
                      : notifStatus === "denied"
                        ? "Ditolak"
                        : "Belum Diatur"}
                  </Text>
                </View>
              </View>

              <Text style={styles.notifDescription}>
                {notifStatus === "granted"
                  ? "Notifikasi aktif. Anda akan mendapat peringatan otomatis setiap memindai barcode kopi dan dapat menguji pengingat terjadwal."
                  : notifStatus === "denied" && !notifCanAskAgain
                    ? "Izin notifikasi ditolak permanen oleh sistem. Buka Pengaturan perangkat untuk mengizinkannya kembali."
                    : "Aktifkan izin notifikasi untuk menerima peringatan hasil verifikasi keaslian kopi langsung di perangkat Anda."}
              </Text>

              <View style={styles.notifActionStack}>
                {notifStatus === "granted" ? (
                  <>
                    <Text style={styles.notifFieldLabel}>
                      Target Rute Payload (saat notifikasi diketuk)
                    </Text>
                    <View style={styles.notifPresetRow}>
                      {NOTIFICATION_ROUTE_PRESETS.map((item) => (
                        <TouchableOpacity
                          key={item.id}
                          style={[
                            styles.notifPresetChip,
                            localRoutePreset === item.id &&
                              styles.notifPresetChipActive,
                          ]}
                          onPress={() => setLocalRoutePreset(item.id)}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.notifPresetChipText,
                              localRoutePreset === item.id &&
                                styles.notifPresetChipTextActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <TouchableOpacity
                      style={styles.rescanButton}
                      onPress={handleTestInstantNotif}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons
                        name="notifications-active"
                        size={18}
                        color="#ffffff"
                      />
                      <Text style={styles.rescanButtonText}>
                        Tes Notifikasi Instan
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.notifSecondaryButton}
                      onPress={handleScheduleReminderNotif}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons name="schedule" size={18} color="#1d4ed8" />
                      <Text style={styles.notifSecondaryButtonText}>
                        Ingatkan Cek Batch (5 Detik)
                      </Text>
                    </TouchableOpacity>

                    <Text style={styles.notifFieldLabel}>
                      Atur Jam Jadwal Harian (HH : MM)
                    </Text>
                    <View style={styles.notifTimeRow}>
                      <TextInput
                        style={styles.notifTimeInput}
                        value={dailyHour}
                        onChangeText={(v) =>
                          setDailyHour(v.replace(/[^0-9]/g, "").slice(0, 2))
                        }
                        keyboardType="number-pad"
                        maxLength={2}
                        placeholder="08"
                        placeholderTextColor="#94a3b8"
                      />
                      <Text style={styles.notifTimeSeparator}>:</Text>
                      <TextInput
                        style={styles.notifTimeInput}
                        value={dailyMinute}
                        onChangeText={(v) =>
                          setDailyMinute(v.replace(/[^0-9]/g, "").slice(0, 2))
                        }
                        keyboardType="number-pad"
                        maxLength={2}
                        placeholder="00"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.notifSecondaryButton}
                      onPress={handleScheduleDailyNotif}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons name="alarm" size={18} color="#1d4ed8" />
                      <Text style={styles.notifSecondaryButtonText}>
                        Jadwal Harian (
                        {parseClockTime(dailyHour, dailyMinute)?.formatted ??
                          "--:--"}
                        )
                      </Text>
                    </TouchableOpacity>

                    {lastNotificationId && (
                      <>
                        <View style={styles.notifIdBox}>
                          <Text style={styles.notifIdText} numberOfLines={1}>
                            ID Jadwal Terakhir: {lastNotificationId}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={[
                            styles.rescanButton,
                            { backgroundColor: "#f59e0b" },
                          ]}
                          onPress={handleCancelLastNotif}
                          activeOpacity={0.85}
                        >
                          <MaterialIcons
                            name="notifications-off"
                            size={18}
                            color="#ffffff"
                          />
                          <Text style={styles.rescanButtonText}>
                            Batalkan Jadwal Terakhir
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}

                    <TouchableOpacity
                      style={styles.notifDangerButton}
                      onPress={handleClearAllNotifs}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons
                        name="delete-sweep"
                        size={18}
                        color="#b91c1c"
                      />
                      <Text style={styles.notifDangerButtonText}>
                        Bersihkan Semua Notifikasi &amp; Tray
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : notifStatus === "denied" && !notifCanAskAgain ? (
                  <>
                    <TouchableOpacity
                      style={[styles.rescanButton, { backgroundColor: "#f59e0b" }]}
                      onPress={() => Linking.openSettings()}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons name="settings" size={18} color="#ffffff" />
                      <Text style={styles.rescanButtonText}>
                        Buka Pengaturan HP
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.notifSecondaryButton}
                      onPress={handleRequestNotifPermission}
                      activeOpacity={0.85}
                      disabled={notifLoading}
                    >
                      <MaterialIcons name="refresh" size={18} color="#1d4ed8" />
                      <Text style={styles.notifSecondaryButtonText}>
                        {notifLoading
                          ? "Memeriksa..."
                          : "Cek Ulang Status Izin"}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity
                    style={styles.rescanButton}
                    onPress={handleRequestNotifPermission}
                    activeOpacity={0.85}
                    disabled={notifLoading}
                  >
                    <MaterialIcons
                      name="notifications-none"
                      size={18}
                      color="#ffffff"
                    />
                    <Text style={styles.rescanButtonText}>
                      {notifLoading
                        ? "Meminta Izin..."
                        : "Aktifkan Izin Notifikasi"}
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.notifSecondaryButton}
                  onPress={() => router.push("/push")}
                  activeOpacity={0.85}
                >
                  <MaterialIcons name="cloud-queue" size={18} color="#1d4ed8" />
                  <Text style={styles.notifSecondaryButtonText}>
                    Kelola Remote Push Token (Modul 6)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
      <Modal
        visible={showVerificationModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowVerificationModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.verificationCard}>
            {verifiedBatch ? (
              <>
                <View
                  style={[
                    styles.verificationStatusBanner,
                    styles.statusBannerSuccess,
                  ]}
                >
                  <View style={styles.statusIconCircleSuccess}>
                    <MaterialIcons name="verified" size={36} color="#ffffff" />
                  </View>
                  <Text style={styles.statusTitleSuccess}>
                    PRODUK ASLI & TERVERIFIKASI
                  </Text>
                  <Text style={styles.statusSubtitle}>
                    Sertifikasi: {verifiedBatch.certificationNumber}
                  </Text>
                </View>

                <ScrollView
                  style={styles.verificationBody}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.productName}>{verifiedBatch.coffeeName}</Text>
                  <Text style={styles.productBatchCode}>
                    Kode Batch: {verifiedBatch.batchCode}
                  </Text>
                  <View style={styles.detailRowsContainer}>
                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="place" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Asal Kebun</Text>
                      </View>
                      <Text style={styles.infoValue}>{verifiedBatch.origin}</Text>
                    </View>

                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="terrain" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Ketinggian</Text>
                      </View>
                      <Text style={styles.infoValue}>{verifiedBatch.altitude}</Text>
                    </View>

                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="person" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Petani/Kelompok</Text>
                      </View>
                      <Text style={styles.infoValue}>{verifiedBatch.farmer}</Text>
                    </View>

                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="grain" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Varietas Biji</Text>
                      </View>
                      <Text style={styles.infoValue}>{verifiedBatch.variety}</Text>
                    </View>

                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="science" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Metode Proses</Text>
                      </View>
                      <Text style={styles.infoValue}>
                        {verifiedBatch.processMethod}
                      </Text>
                    </View>

                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="local-fire-department" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Level Sangrai</Text>
                      </View>
                      <Text style={styles.infoValue}>
                        {verifiedBatch.roastLevel}
                      </Text>
                    </View>

                    <View style={styles.infoRow}>
                      <View style={styles.infoLabelContainer}>
                        <MaterialIcons name="event" size={16} color="#64748b" />
                        <Text style={styles.infoLabel}>Tanggal Sangrai</Text>
                      </View>
                      <Text style={styles.infoValue}>
                        {verifiedBatch.roastDate}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.notesTitle}>Profil Rasa (Cupping Notes)</Text>
                  <View style={styles.notesChipsRow}>
                    {verifiedBatch.flavorNotes.map((note, index) => (
                      <View key={index} style={styles.noteBadge}>
                        <Text style={styles.noteBadgeText}>{note}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={[styles.modalActionButtons, { marginBottom: 16 }]}>
                    <TouchableOpacity
                      style={styles.modalBtnSecondary}
                      onPress={() => setShowVerificationModal(false)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.modalBtnSecondaryText}>Tutup</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.modalBtnPrimary}
                      onPress={() => {
                        setShowVerificationModal(false);
                        handleOpenScanner();
                      }}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.modalBtnPrimaryText}>Scan Lain</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </>
            ) : (
              <>
                <View
                  style={[
                    styles.verificationStatusBanner,
                    styles.statusBannerError,
                  ]}
                >
                  <View style={styles.statusIconCircleError}>
                    <MaterialIcons name="gpp-bad" size={36} color="#ffffff" />
                  </View>
                  <Text style={styles.statusTitleError}>
                    PRODUK TIDAK TERVERIFIKASI
                  </Text>
                  <Text style={styles.statusSubtitle}>
                    Kode: {scannedResult?.data || "Tidak Diketahui"}
                  </Text>
                </View>

                <View style={styles.verificationBody}>
                  <View style={styles.errorDetailBox}>
                    <Text style={styles.errorDetailText}>
                      {verificationError ||
                        "Kode barcode tidak terdaftar pada basis data resmi Jejak Kopi."}
                    </Text>
                  </View>

                  <View style={styles.warningAdviceBox}>
                    <MaterialIcons name="warning" size={20} color="#f59e0b" />
                    <Text style={styles.warningAdviceText}>
                      Waspada terhadap biji kopi tanpa jaminan asal-usul. Pastikan
                      selalu membeli kemasan resmi berlabel Jejak Kopi.
                    </Text>
                  </View>

                  <View style={styles.modalActionButtons}>
                    <TouchableOpacity
                      style={styles.modalBtnSecondary}
                      onPress={() => setShowVerificationModal(false)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.modalBtnSecondaryText}>Tutup</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.modalBtnPrimary,
                        { backgroundColor: "#ef4444" },
                      ]}
                      onPress={() => {
                        setShowVerificationModal(false);
                        handleOpenScanner();
                      }}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.modalBtnPrimaryText}>Coba Scan Lagi</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
      <Modal
        visible={isCameraOpen}
        animationType="slide"
        transparent={false}
        onRequestClose={handleCloseCamera}
      >
        <SafeAreaView style={styles.cameraModalContainer} edges={["top", "bottom"]}>
          <StatusBar style="light" />

          {isCameraOpen && (
            <CameraView
              style={styles.cameraModalView}
              facing={facing}
              enableTorch={enableTorch}
              barcodeScannerSettings={{
                barcodeTypes: [
                  "qr",
                  "ean13",
                  "ean8",
                  "code128",
                  "code39",
                  "upc_a",
                  "upc_e",
                ],
              }}
              onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
            />
          )}

          <View style={styles.cameraModalOverlay}>
            <View style={styles.cameraTopBar}>
              <TouchableOpacity
                style={styles.cameraIconButton}
                onPress={handleCloseCamera}
                activeOpacity={0.8}
              >
                <MaterialIcons name="close" size={24} color="#ffffff" />
              </TouchableOpacity>

              <Text style={styles.cameraTopTitle}>Arahkan ke Barcode</Text>

              <View style={styles.cameraTopActions}>
                <TouchableOpacity
                  style={styles.cameraIconButton}
                  onPress={handleToggleCameraFacing}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name="flip-camera-ios"
                    size={22}
                    color="#ffffff"
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.cameraIconButton,
                    enableTorch && styles.cameraIconButtonActive,
                  ]}
                  onPress={() => setEnableTorch((prev) => !prev)}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name={enableTorch ? "flash-on" : "flash-off"}
                    size={22}
                    color={enableTorch ? "#fbbf24" : "#ffffff"}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.targetFrame}>
              <View style={[styles.corner, styles.cornerTopLeft]} />
              <View style={[styles.corner, styles.cornerTopRight]} />
              <View style={[styles.corner, styles.cornerBottomLeft]} />
              <View style={[styles.corner, styles.cornerBottomRight]} />
            </View>

            <View style={styles.instructionPill}>
              <MaterialIcons
                name={scanned ? "check-circle" : "center-focus-strong"}
                size={16}
                color={scanned ? "#4ade80" : "#ffffff"}
              />
              <Text style={styles.instructionText}>
                {scanned
                  ? "Barcode Terdeteksi! Memverifikasi..."
                  : "Posisikan kode di dalam kotak"}
              </Text>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
      {isVerifying && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#2563eb" />
            <Text style={styles.loadingText}>Memverifikasi Keaslian...</Text>
            <Text style={styles.loadingSubtext}>
              Mencocokkan kode ke database Jejak Kopi
            </Text>
          </View>
        </View>
      )}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("beranda")}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name="home"
            size={24}
            color={activeTab === "beranda" ? "#2563eb" : "#434655"}
          />
          <Text
            style={[
              styles.navLabel,
              activeTab === "beranda" && styles.navLabelActive,
            ]}
          >
            Beranda
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setBatchLoading(true);
            setActiveTab("batch");
          }}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name="inventory-2"
            size={24}
            color={activeTab === "batch" ? "#2563eb" : "#434655"}
          />
          <Text
            style={[
              styles.navLabel,
              activeTab === "batch" && styles.navLabelActive,
            ]}
          >
            Batch
          </Text>
        </TouchableOpacity>
        <View style={styles.qrButtonWrapper}>
          <TouchableOpacity
            style={styles.qrButton}
            activeOpacity={0.9}
            onPress={handleOpenScanner}
          >
            <MaterialIcons name="qr-code-scanner" size={28} color="#ffffff" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("pesanan")}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name="local-shipping"
            size={24}
            color={activeTab === "pesanan" ? "#2563eb" : "#434655"}
          />
          <Text
            style={[
              styles.navLabel,
              activeTab === "pesanan" && styles.navLabelActive,
            ]}
          >
            Pesanan
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("profil")}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name="account-circle"
            size={24}
            color={activeTab === "profil" ? "#2563eb" : "#434655"}
          />
          <Text
            style={[
              styles.navLabel,
              activeTab === "profil" && styles.navLabelActive,
            ]}
          >
            Profil
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
