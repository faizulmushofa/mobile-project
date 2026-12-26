import { CustomDialog } from "@/components/custom-dialog";
import { useToast } from "@/components/custom-toast";
import { useAuth } from "@/hooks/use-auth";
import { fetchAllBatches, verifyBatchCode } from "@/services/batch-service";
import {
  requestNotificationPermission,
  sendInstantNotification,
  subscribeHomeNotificationIntent,
} from "@/services/notification-service";
import { fetchMyOrders } from "@/services/order-service";
import { styles } from "@/styles/home.styles";
import { CoffeeBatch } from "@/types/coffee";
import { Order, OrderStatus } from "@/types/order";
import { MaterialIcons } from "@expo/vector-icons";
import {
  BarcodeScanningResult,
  CameraType,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  Switch,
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

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; bg: string; color: string }
> = {
  pending: { label: "Menunggu", bg: "#FEF3C7", color: "#B45309" },
  paid: { label: "Sudah Dibayar", bg: "#DCFCE7", color: "#16A34A" },
  processing: { label: "Diproses", bg: "#DCFCE7", color: "#16A34A" },
  shipped: { label: "Sedang Dikirim", bg: "#DCFCE7", color: "#16A34A" },
  delivered: { label: "Selesai", bg: "#F3F4F6", color: "#6B7280" },
  cancelled: { label: "Dibatalkan", bg: "#FEE2E2", color: "#B91C1C" },
};

const ORDER_MINI_STEPS = ["Dipesan", "Disangrai", "Dikirim", "Tiba"];

const formatShortOrderDate = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  });
};

const ORDER_FILTERS: { key: "all" | OrderStatus; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "pending", label: "Menunggu" },
  { key: "processing", label: "Diproses" },
  { key: "shipped", label: "Dikirim" },
  { key: "delivered", label: "Selesai" },
];

const ORDER_TIMELINE_STEPS: { key: OrderStatus; label: string }[] = [
  { key: "pending", label: "Pesanan Dibuat" },
  { key: "processing", label: "Disangrai & Dikemas" },
  { key: "shipped", label: "Dalam Pengiriman Kurir" },
  { key: "delivered", label: "Pesanan Tiba" },
];

const ORDER_STEP_INDEX: Record<OrderStatus, number> = {
  pending: 0,
  paid: 1,
  processing: 1,
  shipped: 2,
  delivered: 3,
  cancelled: -1,
};

const formatRupiah = (amount: number): string =>
  `Rp ${amount.toLocaleString("id-ID")}`;

const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

type JournalCategory = "Semua" | "Penyajian" | "Resep Es Kopi" | "Kabar Kebun";

const JOURNAL_FILTERS: JournalCategory[] = [
  "Semua",
  "Penyajian",
  "Resep Es Kopi",
  "Kabar Kebun",
];

interface FreshBatchHighlight {
  id: string;
  batchCode: string;
  pillText: string;
  title: string;
  price: number;
  imageUrl: string;
}

const FRESH_BATCH_HIGHLIGHTS: FreshBatchHighlight[] = [
  {
    id: "fb-1",
    batchCode: "ANOM-04-ARG",
    pillText: "BATCH #04 • SISA 14",
    title: "Arabica Malang",
    price: 85000,
    imageUrl: "https://kopianom.my.id/images/arabica.jpeg",
  },
  {
    id: "fb-2",
    batchCode: "ANOM-04-ROB",
    pillText: "BATCH #04 • SISA 28",
    title: "Fine Robusta",
    price: 65000,
    imageUrl: "https://kopianom.my.id/images/robusta.jpeg",
  },
  {
    id: "fb-3",
    batchCode: "ANOM-01-EXC",
    pillText: "BATCH #03 • SISA 9",
    title: "Rare Excelsa",
    price: 90000,
    imageUrl: "https://kopianom.my.id/images/excelsa.jpeg",
  },
  {
    id: "fb-4",
    batchCode: "ANOM-02-WINE",
    pillText: "BATCH #02 • SISA 6",
    title: "Excelsa Wine",
    price: 110000,
    imageUrl: "https://kopianom.my.id/images/sangrai.jpeg",
  },
];

interface JournalArticle {
  id: string;
  category: Exclude<JournalCategory, "Semua">;
  badge: string;
  title: string;
  imageUrl: string;
  pairing?: string;
  featured?: boolean;
}

const JOURNAL_ARTICLES: JournalArticle[] = [
  {
    id: "art-1",
    category: "Penyajian",
    badge: "PENYAJIAN • 2 MNT BACA",
    title: "Rahasia Kopi Tubruk Ampas Bersih Tanpa Saringan Mahal",
    imageUrl: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800",
    pairing: "Cocok dengan: Fine Robusta #04",
    featured: true,
  },
  {
    id: "art-2",
    category: "Resep Es Kopi",
    badge: "RESEP ES KOPI • 3 MNT BACA",
    title: "Es Kopi Susu Gula Aren ala Kedai Malang di Rumah",
    imageUrl: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=500",
  },
  {
    id: "art-3",
    category: "Kabar Kebun",
    badge: "KABAR KEBUN • 4 MNT BACA",
    title: "Panen Petik Merah Lereng Wajak Masuk Tahap Penjemuran",
    imageUrl: "https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=500",
  },
];

export default function HomeScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<HomeTab>(
    () => parseHomeTab(params.tab) ?? "beranda"
  );
  const { logout, user } = useAuth();
  const { showToast } = useToast();
  const [permission, requestPermission] = useCameraPermissions();
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [facing, setFacing] = useState<CameraType>("back");
  const [scanCount, setScanCount] = useState<number>(0);
  const [scanned, setScanned] = useState<boolean>(false);
  const [scannedResult, setScannedResult] = useState<ScannedData | null>(null);
  const [enableTorch, setEnableTorch] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verifiedBatch, setVerifiedBatch] = useState<CoffeeBatch | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [showVerificationModal, setShowVerificationModal] = useState<boolean>(false);
  const [batches, setBatches] = useState<CoffeeBatch[]>([]);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [orderFilter, setOrderFilter] = useState<"all" | OrderStatus>("all");
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderLoading, setOrderLoading] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cartCount, setCartCount] = useState<number>(2);
  const [journalFilter, setJournalFilter] = useState<JournalCategory>("Semua");
  const [batchSearch, setBatchSearch] = useState<string>("");
  const [batchStatusFilter, setBatchStatusFilter] = useState<
    "active" | "preorder" | "archived"
  >("active");
  const [customProfileName, setCustomProfileName] = useState<string | null>(
    null
  );
  const [customProfilePhone, setCustomProfilePhone] = useState<string | null>(
    null
  );
  const [profileCity, setProfileCity] = useState<string>("Kota Malang");
  const [profileAddress, setProfileAddress] = useState<string>(
    "Jl. Merdeka No. 12, Lowokwaru, Malang"
  );
  const [batchReleaseNotif, setBatchReleaseNotif] = useState<boolean>(true);
  const [showEditProfileModal, setShowEditProfileModal] =
    useState<boolean>(false);
  const [showAddressModal, setShowAddressModal] = useState<boolean>(false);
  const [showScanHistoryModal, setShowScanHistoryModal] =
    useState<boolean>(false);
  const [draftName, setDraftName] = useState<string>("");
  const [draftPhone, setDraftPhone] = useState<string>("");
  const [draftCity, setDraftCity] = useState<string>("");
  const [draftAddress, setDraftAddress] = useState<string>("");
  const [showLogoutDialog, setShowLogoutDialog] = useState<boolean>(false);
  const [cameraDialog, setCameraDialog] = useState<{
    visible: boolean;
    title: string;
    description: string;
    canOpenSettings: boolean;
  }>({
    visible: false,
    title: "",
    description: "",
    canOpenSettings: false,
  });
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

  useEffect(() => {
    let isMounted = true;
    if (activeTab === "pesanan") {
      fetchMyOrders()
        .then((data) => {
          if (isMounted) {
            setOrders(data);
            setOrderError(null);
            setOrderLoading(false);
          }
        })
        .catch((err: unknown) => {
          if (isMounted) {
            setOrders([]);
            setOrderError(
              err instanceof Error
                ? err.message
                : "Gagal memuat riwayat pesanan."
            );
            setOrderLoading(false);
          }
        });
    }
    return () => {
      isMounted = false;
    };
  }, [activeTab]);
  const handleOpenScanner = async () => {
    if (!permission) {
      showToast("Sedang memeriksa izin kamera...", "error");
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
          setCameraDialog({
            visible: true,
            title: "Izin Kamera Ditolak",
            description:
              "Akses kamera telah dinonaktifkan. Silakan aktifkan izin kamera melalui Pengaturan perangkat untuk menggunakan fitur pemindai.",
            canOpenSettings: true,
          });
        } else {
          setCameraDialog({
            visible: true,
            title: "Izin Kamera Dibutuhkan",
            description:
              "Izin kamera diperlukan untuk memindai barcode atau QR code kemasan Kopi Anom.",
            canOpenSettings: false,
          });
        }
      }
    } catch {
      showToast("Gagal meminta izin akses kamera.", "error");
    }
  };
  const handleCloseCamera = () => {
    setIsCameraOpen(false);
    setEnableTorch(false);
  };

  const handleToggleCameraFacing = () => {
    setFacing((current) => (current === "back" ? "front" : "back"));
  };

  const handleToggleBatchNotif = async (nextValue: boolean) => {
    setBatchReleaseNotif(nextValue);
    if (!nextValue) return;
    try {
      const info = await requestNotificationPermission();
      if (info.granted) {
        await sendInstantNotification(
          "Notifikasi Batch Baru Aktif",
          "Anda akan mendapat kabar saat batch segar Kopi Anom tersedia."
        );
      }
    } catch {
      // tetap simpan toggle state secara lokal
    }
  };

  const handleCopyTrackingNumber = async (trackingNumber: string) => {
    await Clipboard.setStringAsync(trackingNumber);
    showToast(`Nomor resi ${trackingNumber} disalin`, "success");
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
        const nextScanCount = scanCount + 1;
        setScanCount(nextScanCount);

        if (nextScanCount % 3 === 0) {
          void sendInstantNotification(
            "Target Verifikasi Tercapai!",
            `Anda sudah melakukan ${nextScanCount}x verifikasi kopi.`,
            { screen: "/home", tab: "batch", scanCount: String(nextScanCount) }
          ).catch(() => { });
        } else {
          void sendInstantNotification(
            "Produk Terverifikasi Asli",
            `${batchData.coffeeName} (${batchData.batchCode}) dari ${batchData.origin} terdaftar resmi.`,
            {
              screen: "/home",
              tab: "batch",
              batchCode: batchData.batchCode,
              status: "AUTHENTIC",
            }
          ).catch(() => { });
        }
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
        ).catch(() => { });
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

  const handleAddToCart = (coffeeTitle: string) => {
    setCartCount((prev) => prev + 1);
    showToast(`${coffeeTitle} ditambahkan ke keranjang.`, "success");
  };

  const confirmLogout = async () => {
    setShowLogoutDialog(false);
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

  const handleLogout = () => {
    setShowLogoutDialog(true);
  };

  const profileName =
    customProfileName || user?.name?.trim() || "Raka Pratama";
  const profilePhone =
    customProfilePhone || user?.phone?.trim() || "0812-3456-7890";
  const firstName = profileName.split(/\s+/)[0] || "Raka";
  const stampsFilled = Math.min(2 + scanCount, 5);
  const totalScannedQr = 4 + scanCount;
  const visibleArticles = JOURNAL_ARTICLES.filter(
    (item) => journalFilter === "Semua" || item.category === journalFilter
  );
  const preorderCount = batches.filter(
    (b) => b.statusType === "fermenting"
  ).length;
  const filteredBatches = batches.filter((b) => {
    const type = b.statusType ?? (b.status === "REVOKED" ? "archived" : "available");
    const matchesTab =
      batchStatusFilter === "active"
        ? type === "available" || type === "limited"
        : batchStatusFilter === "preorder"
          ? type === "fermenting"
          : type === "archived";
    if (!matchesTab) return false;

    const q = batchSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.batchCode.toLowerCase().includes(q) ||
      b.coffeeName.toLowerCase().includes(q) ||
      b.origin.toLowerCase().includes(q)
    );
  });

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <View style={styles.berandaHeaderRow}>
        <View>
          <Text style={styles.berandaEyebrow}>
            {activeTab === "batch"
              ? "TRANSPARANSI & VERIFIKASI"
              : activeTab === "pesanan"
                ? "LACAK PAKET & RIWAYAT"
                : activeTab === "profil"
                  ? "AKUN & PREFERENSI"
                  : "KOPI ANOM • MALANG"}
          </Text>
          <Text style={styles.berandaGreeting}>
            {activeTab === "beranda"
              ? `Selamat Sore, ${firstName}`
              : activeTab === "batch"
                ? "Batch Kopi"
                : activeTab === "pesanan"
                  ? "Pesanan"
                  : "Profil"}
          </Text>
        </View>

        {activeTab !== "profil" && (
          <View style={styles.berandaHeaderActions}>
            {activeTab === "beranda" && (
              <TouchableOpacity
                style={styles.berandaIconBtn}
                activeOpacity={0.8}
                onPress={() => {
                  setOrderLoading(true);
                  setActiveTab("pesanan");
                }}
              >
                <MaterialIcons name="shopping-bag" size={20} color="#111111" />
                {cartCount > 0 && (
                  <View style={styles.berandaCartBadge}>
                    <Text style={styles.berandaCartBadgeText}>{cartCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.berandaIconBtn}
              activeOpacity={0.8}
              onPress={() => setActiveTab("profil")}
            >
              <MaterialIcons
                name="notifications-none"
                size={21}
                color="#111111"
              />
            </TouchableOpacity>
          </View>
        )}
      </View>
      <ScrollView
        contentContainerStyle={styles.mainScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "beranda" && (
          <View>
            <View style={styles.loyaltyCard}>
              <View style={styles.loyaltyTopRow}>
                <View style={styles.loyaltyLeftRow}>
                  <View style={styles.loyaltyCheckCircle}>
                    <MaterialIcons name="check" size={18} color="#FFFFFF" />
                  </View>
                  <View style={styles.loyaltyTextCol}>
                    <Text style={styles.loyaltyTitle}>
                      {stampsFilled} / 5 Stempel Kopi Asli
                    </Text>
                    <Text style={styles.loyaltySubtitle}>
                      Scan QR kemasan di tombol tengah untuk klaim poin gratis 200g
                    </Text>
                  </View>
                </View>

                <View style={styles.loyaltyDotsRow}>
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.loyaltyDot,
                        idx < stampsFilled && styles.loyaltyDotActive,
                      ]}
                    />
                  ))}
                </View>
              </View>
            </View>

            <View style={styles.berandaSectionHeaderRow}>
              <Text style={styles.berandaSectionTitle}>Pesan Batch Segar</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  setBatchLoading(true);
                  setActiveTab("batch");
                }}
              >
                <Text style={styles.sectionLinkText}>Lihat Semua &gt;</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.batchCarousel}
            >
              {FRESH_BATCH_HIGHLIGHTS.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.freshBatchCard}
                  activeOpacity={0.9}
                  onPress={() => handleRunVerification(item.batchCode)}
                >
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.freshBatchImage}
                    contentFit="cover"
                  />
                  <View style={styles.freshBatchPill}>
                    <Text style={styles.freshBatchPillText} numberOfLines={1}>
                      {item.pillText}
                    </Text>
                  </View>
                  <Text style={styles.freshBatchTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View style={styles.freshBatchFooter}>
                    <Text style={styles.freshBatchPrice}>
                      {formatRupiah(item.price)}
                    </Text>
                    <TouchableOpacity
                      style={styles.freshBatchOrderBtn}
                      activeOpacity={0.85}
                      onPress={() => handleAddToCart(item.title)}
                    >
                      <Text style={styles.freshBatchOrderBtnText}>+ Pesan</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}

              <View style={styles.customMixCard}>
                <View>
                  <View style={styles.customMixIconBox}>
                    <MaterialIcons name="tune" size={18} color="#FFFFFF" />
                  </View>
                  <Text style={styles.customMixTitle}>Racik Custom Mix</Text>
                  <Text style={styles.customMixSubtitle}>
                    Arabica × Robusta
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.customMixBtn}
                  activeOpacity={0.85}
                  onPress={() => handleAddToCart("Custom Mix (Arabica × Robusta)")}
                >
                  <Text style={styles.customMixBtnText}>Racik</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={styles.berandaSectionHeaderRow}>
              <Text style={styles.berandaSectionTitle}>Jurnal Seduh &amp; Kabar Kebun</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.journalFilterRow}
            >
              {JOURNAL_FILTERS.map((category) => {
                const isActive = journalFilter === category;
                return (
                  <TouchableOpacity
                    key={category}
                    style={[
                      styles.journalFilterPill,
                      isActive && styles.journalFilterPillActive,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setJournalFilter(category)}
                  >
                    <Text
                      style={[
                        styles.journalFilterText,
                        isActive && styles.journalFilterTextActive,
                      ]}
                    >
                      {category}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {visibleArticles.map((article, index) => {
              const showFeatured = article.featured || index === 0;
              if (showFeatured) {
                return (
                  <View key={article.id} style={styles.featuredArticleCard}>
                    <Image
                      source={{ uri: article.imageUrl }}
                      style={styles.featuredArticleImage}
                      contentFit="cover"
                    />
                    <View style={styles.featuredArticleBody}>
                      <View style={styles.articleBadge}>
                        <Text style={styles.articleBadgeText}>
                          {article.badge}
                        </Text>
                      </View>
                      <Text style={styles.featuredArticleTitle}>
                        {article.title}
                      </Text>
                      <View style={styles.articlePairingStrip}>
                        <Text style={styles.articlePairingText}>
                          {article.pairing || "Cocok dengan: Arabika Malang #04"}
                        </Text>
                        <TouchableOpacity
                          style={styles.articlePairingBtn}
                          activeOpacity={0.75}
                          onPress={() => handleAddToCart("Fine Robusta #04")}
                        >
                          <Text style={styles.articlePairingBtnText}>
                            Pesan →
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              }

              return (
                <View key={article.id} style={styles.compactArticleCard}>
                  <Image
                    source={{ uri: article.imageUrl }}
                    style={styles.compactArticleImage}
                    contentFit="cover"
                  />
                  <View style={styles.compactArticleContent}>
                    <View style={styles.articleBadge}>
                      <Text style={styles.articleBadgeText}>
                        {article.badge}
                      </Text>
                    </View>
                    <Text style={styles.compactArticleTitle} numberOfLines={2}>
                      {article.title}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {activeTab === "batch" && (
          <View>
            <View style={styles.batchSearchBar}>
              <MaterialIcons name="search" size={20} color="#6B7280" />
              <TextInput
                style={styles.batchSearchInput}
                placeholder="Cari kode batch (cth: ANOM-04-ARG)..."
                placeholderTextColor="#9CA3AF"
                value={batchSearch}
                onChangeText={setBatchSearch}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {batchSearch.length > 0 && (
                <TouchableOpacity onPress={() => setBatchSearch("")}>
                  <MaterialIcons name="close" size={18} color="#6B7280" />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.orderFilterRow}>
              {[
                { key: "active" as const, label: "Aktif Tersedia" },
                {
                  key: "preorder" as const,
                  label:
                    preorderCount > 0
                      ? `Pre-Order (${preorderCount})`
                      : "Pre-Order",
                },
                { key: "archived" as const, label: "Arsip Habis" },
              ].map((pill) => {
                const isActive = batchStatusFilter === pill.key;
                return (
                  <TouchableOpacity
                    key={pill.key}
                    style={[
                      styles.journalFilterPill,
                      isActive && styles.journalFilterPillActive,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setBatchStatusFilter(pill.key)}
                  >
                    <Text
                      style={[
                        styles.journalFilterText,
                        isActive && styles.journalFilterTextActive,
                      ]}
                    >
                      {pill.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {batchLoading ? (
              <View style={styles.emptyResultCard}>
                <ActivityIndicator size="large" color="#111111" />
                <Text style={styles.emptyResultTitle}>Memuat Batch...</Text>
              </View>
            ) : filteredBatches.length === 0 ? (
              <View style={styles.emptyResultCard}>
                <View style={styles.emptyResultIconWrapper}>
                  <MaterialIcons name="inventory-2" size={36} color="#94a3b8" />
                </View>
                <Text style={styles.emptyResultTitle}>
                  Batch Tidak Ditemukan
                </Text>
                <Text style={styles.emptyResultText}>
                  Tidak ada batch yang sesuai dengan pencarian atau filter ini.
                </Text>
              </View>
            ) : (
              filteredBatches.map((batch) => {
                const type =
                  batch.statusType ??
                  (batch.status === "REVOKED" ? "archived" : "available");
                const isArchived = type === "archived";
                const isPreorder = type === "fermenting";
                const stockRemaining = batch.stockRemaining ?? 14;
                const stockTotal = Math.max(batch.stockTotal ?? 60, 1);
                const stockRatio = Math.max(
                  0,
                  Math.min(1, stockRemaining / stockTotal)
                );

                return (
                  <View key={batch.id} style={styles.passportCard}>
                    <View style={styles.passportHeader}>
                      <View style={styles.passportBatchBadge}>
                        <Text
                          style={styles.passportBatchBadgeText}
                          numberOfLines={1}
                        >
                          {batch.batchCode}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.passportStatusBadge,
                          isArchived
                            ? { backgroundColor: "#F3F4F6", borderColor: "#E5E5E3" }
                            : isPreorder
                              ? { backgroundColor: "#FEF3C7", borderColor: "#FDE68A" }
                              : { backgroundColor: "#DCFCE7", borderColor: "#BBF7D0" },
                        ]}
                      >
                        <MaterialIcons
                          name={isArchived ? "inventory" : "check"}
                          size={13}
                          color={
                            isArchived
                              ? "#6B7280"
                              : isPreorder
                                ? "#B45309"
                                : "#16A34A"
                          }
                        />
                        <Text
                          style={[
                            styles.passportStatusText,
                            {
                              color: isArchived
                                ? "#6B7280"
                                : isPreorder
                                  ? "#B45309"
                                  : "#16A34A",
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {isArchived
                            ? "Arsip • Habis"
                            : isPreorder
                              ? `Pre-Order • Sisa ${stockRemaining}`
                              : `Terverifikasi • Sisa ${stockRemaining}`}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.batchProductRow}>
                      <Image
                        source={{
                          uri:
                            batch.thumbnailUrl ||
                            "https://kopianom.my.id/images/arabica.jpeg",
                        }}
                        style={styles.batchThumb}
                        contentFit="cover"
                      />
                      <View style={styles.batchProductMeta}>
                        <Text
                          style={styles.batchProductTitle}
                          numberOfLines={1}
                        >
                          {batch.coffeeName}
                        </Text>
                        <View style={styles.batchOriginRow}>
                          <MaterialIcons
                            name="place"
                            size={14}
                            color="#6B7280"
                          />
                          <Text
                            style={styles.batchOriginText}
                            numberOfLines={1}
                          >
                            {batch.origin} • {batch.altitude}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.batchSpecBox}>
                      <View style={styles.batchSpecRow}>
                        <View style={styles.batchSpecCell}>
                          <Text style={styles.batchSpecLabel}>
                            Kelompok Tani
                          </Text>
                          <Text style={styles.batchSpecValue} numberOfLines={1}>
                            {batch.farmer}
                          </Text>
                        </View>
                        <View style={styles.batchSpecCell}>
                          <Text style={styles.batchSpecLabel}>Proses Olah</Text>
                          <Text style={styles.batchSpecValue} numberOfLines={1}>
                            {batch.processMethod}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.batchSpecRow}>
                        <View style={styles.batchSpecCell}>
                          <Text style={styles.batchSpecLabel}>Kadar Air</Text>
                          <Text
                            style={styles.batchSpecValueGreen}
                            numberOfLines={1}
                          >
                            {batch.moistureContent || "11,2% Optimal"}
                          </Text>
                        </View>
                        <View style={styles.batchSpecCell}>
                          <Text style={styles.batchSpecLabel}>Tgl Sangrai</Text>
                          <Text style={styles.batchSpecValue} numberOfLines={1}>
                            {batch.roastDate}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {!isArchived && (
                      <View style={styles.batchStockSection}>
                        <View style={styles.batchStockHeader}>
                          <Text style={styles.batchStockLabel}>
                            Sisa Stok Batch
                          </Text>
                          <Text style={styles.batchStockValue}>
                            {stockRemaining}/{stockTotal} Pouch
                          </Text>
                        </View>
                        <View style={styles.batchStockTrack}>
                          <View
                            style={[
                              styles.batchStockFill,
                              { width: `${Math.round(stockRatio * 100)}%` },
                            ]}
                          />
                        </View>
                      </View>
                    )}

                    <View style={styles.batchActionRow}>
                      <TouchableOpacity
                        style={styles.batchBtnOutline}
                        activeOpacity={0.85}
                        onPress={() => handleRunVerification(batch.batchCode)}
                      >
                        <MaterialIcons
                          name="verified-user"
                          size={16}
                          color="#111111"
                        />
                        <Text style={styles.batchBtnOutlineText}>
                          Detail Paspor
                        </Text>
                      </TouchableOpacity>

                      {!isArchived && (
                        <TouchableOpacity
                          style={styles.batchBtnSolid}
                          activeOpacity={0.85}
                          onPress={() => handleAddToCart(batch.coffeeName)}
                        >
                          <Text style={styles.batchBtnSolidText}>
                            {isPreorder ? "Booking Pre-Order" : "Pesan Batch"}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {activeTab === "pesanan" && (
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.journalFilterRow}
            >
              {ORDER_FILTERS.map((filter) => {
                const isActive = orderFilter === filter.key;
                const shippedCount =
                  filter.key === "shipped"
                    ? orders.filter((o) => o.status === "shipped").length
                    : 0;
                const pillLabel =
                  shippedCount > 0
                    ? `${filter.label} (${shippedCount})`
                    : filter.label;
                return (
                  <TouchableOpacity
                    key={filter.key}
                    style={[
                      styles.journalFilterPill,
                      isActive && styles.journalFilterPillActive,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setOrderFilter(filter.key)}
                  >
                    <Text
                      style={[
                        styles.journalFilterText,
                        isActive && styles.journalFilterTextActive,
                      ]}
                    >
                      {pillLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {orderLoading ? (
              <View style={styles.emptyResultCard}>
                <ActivityIndicator size="large" color="#111111" />
                <Text style={styles.emptyResultTitle}>Memuat Pesanan...</Text>
              </View>
            ) : orders.filter(
                (order) => orderFilter === "all" || order.status === orderFilter
              ).length === 0 ? (
              <View style={styles.emptyResultCard}>
                <View style={styles.emptyResultIconWrapper}>
                  <MaterialIcons
                    name="local-shipping"
                    size={36}
                    color="#9CA3AF"
                  />
                </View>
                <Text style={styles.emptyResultTitle}>
                  Belum ada pesanan kopi
                </Text>
                <Text style={styles.emptyResultText}>
                  {orderError ||
                    "Pesanan kopi Anda akan tampil di sini lengkap dengan nomor resi dan status pengiriman."}
                </Text>
                <TouchableOpacity
                  style={styles.orderEmptyBtn}
                  activeOpacity={0.85}
                  onPress={() => setActiveTab("beranda")}
                >
                  <Text style={styles.orderEmptyBtnText}>
                    Pesan Kopi Sekarang
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              orders
                .filter(
                  (order) =>
                    orderFilter === "all" || order.status === orderFilter
                )
                .map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const firstItem = order.items[0];
                  const extraCount = order.items.length - 1;
                  const isFinished =
                    order.status === "delivered" ||
                    order.status === "cancelled";
                  const currentStep = ORDER_STEP_INDEX[order.status] ?? 0;
                  const itemDetail = [
                    firstItem?.grind || "Biji Utuh",
                    `${firstItem?.qty ?? 1} Pouch`,
                  ].join(" • ");
                  const fullItemDetail =
                    extraCount > 0
                      ? `${itemDetail} (+${extraCount} produk lainnya)`
                      : itemDetail;
                  const checkpointText =
                    order.last_checkpoint ||
                    (order.status === "shipped"
                      ? `Paket dalam perjalanan kurir${order.estimated_arrival ? ` • Est. ${order.estimated_arrival}` : ""}`
                      : order.status === "processing"
                        ? "Sedang disangrai & dikemas oleh tim roastery"
                        : "Menunggu konfirmasi pembayaran");

                  return (
                    <View key={String(order.id)} style={styles.orderCard}>
                      <View style={styles.orderCardHeader}>
                        <Text style={styles.orderTopMetaText}>
                          {order.invoice_number} •{" "}
                          {formatShortOrderDate(order.created_at)}
                        </Text>
                        <View
                          style={[
                            styles.orderBadgePill,
                            { backgroundColor: statusMeta.bg },
                          ]}
                        >
                          {isFinished ? (
                            <MaterialIcons
                              name="check"
                              size={12}
                              color={statusMeta.color}
                            />
                          ) : (
                            <View
                              style={[
                                styles.orderBadgeDot,
                                { backgroundColor: statusMeta.color },
                              ]}
                            />
                          )}
                          <Text
                            style={[
                              styles.orderBadgeLabel,
                              { color: statusMeta.color },
                            ]}
                          >
                            {statusMeta.label}
                          </Text>
                        </View>
                      </View>

                      {!isFinished && (
                        <View style={styles.orderStepperWrap}>
                          <View style={styles.orderStepperTrackRow}>
                            {ORDER_MINI_STEPS.map((label, idx) => {
                              const isDone = idx < currentStep;
                              const isCurrent = idx === currentStep;
                              return (
                                <View
                                  key={label}
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    flex: idx < ORDER_MINI_STEPS.length - 1 ? 1 : 0,
                                  }}
                                >
                                  <View
                                    style={[
                                      styles.orderStepperNode,
                                      isDone && styles.orderStepperNodeDone,
                                      isCurrent &&
                                        styles.orderStepperNodeActiveOuter,
                                    ]}
                                  >
                                    {isDone ? (
                                      <MaterialIcons
                                        name="check"
                                        size={12}
                                        color="#FFFFFF"
                                      />
                                    ) : isCurrent ? (
                                      <View
                                        style={styles.orderStepperInnerDot}
                                      />
                                    ) : (
                                      <View
                                        style={
                                          styles.orderStepperInnerDotPending
                                        }
                                      />
                                    )}
                                  </View>
                                  {idx < ORDER_MINI_STEPS.length - 1 && (
                                    <View
                                      style={[
                                        styles.orderStepperLine,
                                        isDone && styles.orderStepperLineDone,
                                      ]}
                                    />
                                  )}
                                </View>
                              );
                            })}
                          </View>
                          <View style={styles.orderStepperLabelsRow}>
                            {ORDER_MINI_STEPS.map((label, idx) => {
                              const isDone = idx < currentStep;
                              const isCurrent = idx === currentStep;
                              return (
                                <Text
                                  key={label}
                                  style={[
                                    styles.orderStepperLabel,
                                    isDone && styles.orderStepperLabelDone,
                                    isCurrent && styles.orderStepperLabelActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {label}
                                </Text>
                              );
                            })}
                          </View>
                        </View>
                      )}

                      <View style={styles.orderProductRow}>
                        <Image
                          source={{
                            uri:
                              firstItem?.image_url ||
                              "https://kopianom.my.id/images/arabica.jpeg",
                          }}
                          style={styles.orderThumb}
                          contentFit="cover"
                        />
                        <View style={styles.batchProductMeta}>
                          <Text
                            style={styles.batchProductTitle}
                            numberOfLines={1}
                          >
                            {firstItem?.name || "Pesanan Kopi Anom"}
                          </Text>
                          <Text
                            style={styles.batchOriginText}
                            numberOfLines={1}
                          >
                            {fullItemDetail}
                          </Text>
                        </View>
                      </View>

                      {!isFinished && (
                        <View style={styles.orderCourierBox}>
                          <View style={styles.orderCourierTopRow}>
                            <View style={styles.orderCourierLeft}>
                              <MaterialIcons
                                name="local-shipping"
                                size={16}
                                color="#111111"
                              />
                              <Text
                                style={styles.orderCourierText}
                                numberOfLines={1}
                              >
                                {order.courier || "Kurir Ekspedisi"} •{" "}
                                {order.tracking_number || "Menunggu Resi"}
                              </Text>
                            </View>
                            {order.tracking_number ? (
                              <TouchableOpacity
                                activeOpacity={0.7}
                                onPress={() =>
                                  handleCopyTrackingNumber(
                                    order.tracking_number!
                                  )
                                }
                              >
                                <MaterialIcons
                                  name="content-copy"
                                  size={16}
                                  color="#6B7280"
                                />
                              </TouchableOpacity>
                            ) : null}
                          </View>
                          <Text
                            style={styles.orderCheckpointText}
                            numberOfLines={2}
                          >
                            {checkpointText}
                          </Text>
                        </View>
                      )}

                      <View style={styles.orderCardFooter}>
                        <View>
                          {!isFinished && (
                            <Text style={styles.orderTotalLabel}>
                              Total Pesanan
                            </Text>
                          )}
                          <Text style={styles.orderTotalValue}>
                            {formatRupiah(order.grand_total)}
                          </Text>
                        </View>

                        {isFinished ? (
                          <View style={styles.orderActionPair}>
                            <TouchableOpacity
                              style={styles.orderBtnOutlinePill}
                              activeOpacity={0.8}
                              onPress={handleOpenScanner}
                            >
                              <MaterialIcons
                                name="qr-code-scanner"
                                size={15}
                                color="#111111"
                              />
                              <Text style={styles.orderBtnOutlineText}>
                                Scan QR
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.orderBtnSolidPill}
                              activeOpacity={0.85}
                              onPress={() =>
                                handleAddToCart(
                                  firstItem?.name || "Pesanan Kopi Anom"
                                )
                              }
                            >
                              <Text style={styles.orderBtnSolidText}>
                                Pesan Lagi
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <TouchableOpacity
                            style={styles.orderBtnSolidPill}
                            activeOpacity={0.85}
                            onPress={() => setSelectedOrder(order)}
                          >
                            <Text style={styles.orderBtnSolidText}>
                              Lacak Paket
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })
            )}
          </View>
        )}

        {activeTab === "profil" && (
          <View>
            <View style={styles.profilIdentityCard}>
              <View style={styles.profilAvatarCircle}>
                <Text style={styles.profilAvatarInitials}>
                  {getInitials(profileName)}
                </Text>
              </View>

              <View style={styles.profilIdentityInfo}>
                <Text style={styles.profilNameText} numberOfLines={1}>
                  {profileName}
                </Text>
                <Text style={styles.profilSubText} numberOfLines={1}>
                  {profilePhone} • {profileCity}
                </Text>
                <View style={styles.profilVerifiedPill}>
                  <MaterialIcons name="check" size={12} color="#16A34A" />
                  <Text style={styles.profilVerifiedText}>
                    Member Terverifikasi
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.profilEditBtn}
                activeOpacity={0.8}
                onPress={() => {
                  setDraftName(profileName);
                  setDraftPhone(profilePhone);
                  setDraftCity(profileCity);
                  setShowEditProfileModal(true);
                }}
              >
                <Text style={styles.profilEditBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.profilStatsCard}>
              <View style={styles.profilStatCol}>
                <Text style={styles.profilStatGreen}>
                  {stampsFilled} / 5
                </Text>
                <Text style={styles.profilStatLabel}>Stempel Asli</Text>
              </View>
              <View style={styles.profilStatDivider} />
              <View style={styles.profilStatCol}>
                <Text style={styles.profilStatWhite}>{totalScannedQr}</Text>
                <Text style={styles.profilStatLabel}>QR Di-scan</Text>
              </View>
              <View style={styles.profilStatDivider} />
              <View style={styles.profilStatCol}>
                <Text style={styles.profilStatWhite}>1</Text>
                <Text style={styles.profilStatLabel}>Racikan Mix</Text>
              </View>
            </View>

            <Text style={styles.profilSectionTitle}>Kebiasaan Ngopiku</Text>
            <View style={styles.profilMenuCard}>
              <View style={styles.profilMenuRow}>
                <View style={styles.profilMenuIconBox}>
                  <MaterialIcons name="tune" size={19} color="#111111" />
                </View>
                <View style={styles.profilMenuContent}>
                  <Text style={styles.profilMenuTitle}>
                    Racikan Favorit:{"\n"}70% Arabica : 30% Robusta
                  </Text>
                  <Text style={styles.profilMenuSubtitle}>
                    Giling Halus - Tubruk • 200g
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.profilMenuPesanBtn}
                  activeOpacity={0.85}
                  onPress={() =>
                    handleAddToCart("Racikan Favorit (70% Arabica : 30% Robusta)")
                  }
                >
                  <Text style={styles.profilMenuPesanText}>Pesan</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.profilMenuDivider} />

              <TouchableOpacity
                style={styles.profilMenuRow}
                activeOpacity={0.75}
                onPress={() => setShowScanHistoryModal(true)}
              >
                <View style={styles.profilMenuIconBox}>
                  <MaterialIcons name="qr-code-2" size={19} color="#111111" />
                </View>
                <View style={styles.profilMenuContent}>
                  <Text style={styles.profilMenuTitle}>
                    Riwayat Scan QR Asli
                  </Text>
                  <Text style={styles.profilMenuSubtitle}>
                    {totalScannedQr} kemasan terverifikasi milikmu
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#9CA3AF" />
              </TouchableOpacity>

              <View style={styles.profilMenuDivider} />

              <TouchableOpacity
                style={styles.profilMenuRow}
                activeOpacity={0.75}
                onPress={() => {
                  setDraftAddress(profileAddress);
                  setShowAddressModal(true);
                }}
              >
                <View style={styles.profilMenuIconBox}>
                  <MaterialIcons name="location-on" size={19} color="#111111" />
                </View>
                <View style={styles.profilMenuContent}>
                  <Text style={styles.profilMenuTitle}>
                    Alamat Pengiriman Utama
                  </Text>
                  <Text style={styles.profilMenuSubtitle} numberOfLines={1}>
                    {profileAddress}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            </View>

            <Text style={styles.profilSectionTitle}>
              Kopi Anom &amp; Pengaturan
            </Text>
            <View style={styles.profilMenuCard}>
              <TouchableOpacity
                style={styles.profilMenuRow}
                activeOpacity={0.75}
                onPress={() =>
                  void Linking.openURL("https://kopianom.my.id/cerita").catch(
                    () => {}
                  )
                }
              >
                <View style={styles.profilMenuIconBox}>
                  <MaterialIcons name="eco" size={19} color="#111111" />
                </View>
                <View style={styles.profilMenuContent}>
                  <Text style={styles.profilMenuTitle}>
                    Cerita &amp; Pesan Petani Malang
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#9CA3AF" />
              </TouchableOpacity>

              <View style={styles.profilMenuDivider} />

              <View style={styles.profilMenuRow}>
                <View style={styles.profilMenuIconBox}>
                  <MaterialIcons
                    name="notifications-none"
                    size={19}
                    color="#111111"
                  />
                </View>
                <View style={styles.profilMenuContent}>
                  <Text style={styles.profilMenuTitle}>
                    Notifikasi Rilis Batch Baru
                  </Text>
                </View>
                <Switch
                  value={batchReleaseNotif}
                  onValueChange={handleToggleBatchNotif}
                  trackColor={{ false: "#D1D5DB", true: "#16A34A" }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.profilMenuDivider} />

              <TouchableOpacity
                style={styles.profilMenuRow}
                activeOpacity={0.75}
                onPress={() =>
                  void Linking.openURL(
                    "https://wa.me/6281234567890?text=Halo%20Roaster%20Kopi%20Anom"
                  ).catch(() => {})
                }
              >
                <View style={styles.profilMenuIconBox}>
                  <MaterialIcons
                    name="chat-bubble-outline"
                    size={18}
                    color="#111111"
                  />
                </View>
                <View style={styles.profilMenuContent}>
                  <Text style={styles.profilMenuTitle}>
                    Tanya Roaster &amp; Bantuan
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.profilLogoutCard}
              activeOpacity={0.85}
              onPress={handleLogout}
            >
              <Text style={styles.profilLogoutText}>Keluar Akun</Text>
            </TouchableOpacity>

            <Text style={styles.profilVersionCaption}>
              Kopi Anom App v1.0 • Malang
            </Text>
          </View>
        )}
      </ScrollView>
      <Modal
        visible={showEditProfileModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowEditProfileModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.verificationCard}>
            <View style={styles.verificationBody}>
              <Text style={styles.productName}>Edit Profil</Text>
              <Text style={styles.orderDateText}>
                Perbarui nama, nomor WhatsApp, dan kota Anda.
              </Text>
              <Text style={[styles.batchSpecLabel, { marginTop: 12 }]}>
                Nama Lengkap
              </Text>
              <TextInput
                style={styles.profilInput}
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Nama lengkap"
              />
              <Text style={styles.batchSpecLabel}>Nomor WhatsApp</Text>
              <TextInput
                style={styles.profilInput}
                value={draftPhone}
                onChangeText={setDraftPhone}
                keyboardType="phone-pad"
                placeholder="0812-3456-7890"
              />
              <Text style={styles.batchSpecLabel}>Kota</Text>
              <TextInput
                style={styles.profilInput}
                value={draftCity}
                onChangeText={setDraftCity}
                placeholder="Kota Malang"
              />
              <View style={styles.modalActionButtons}>
                <TouchableOpacity
                  style={styles.modalBtnSecondary}
                  onPress={() => setShowEditProfileModal(false)}
                >
                  <Text style={styles.modalBtnSecondaryText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalBtnPrimary}
                  onPress={() => {
                    if (draftName.trim()) setCustomProfileName(draftName.trim());
                    if (draftPhone.trim())
                      setCustomProfilePhone(draftPhone.trim());
                    if (draftCity.trim()) setProfileCity(draftCity.trim());
                    setShowEditProfileModal(false);
                  }}
                >
                  <Text style={styles.modalBtnPrimaryText}>Simpan</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showAddressModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAddressModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.verificationCard}>
            <View style={styles.verificationBody}>
              <Text style={styles.productName}>Alamat Pengiriman Utama</Text>
              <Text style={[styles.batchSpecLabel, { marginTop: 10 }]}>
                Alamat Lengkap
              </Text>
              <TextInput
                style={[styles.profilInput, { minHeight: 72 }]}
                value={draftAddress}
                onChangeText={setDraftAddress}
                multiline
                placeholder="Masukkan alamat pengiriman"
              />
              <View style={styles.modalActionButtons}>
                <TouchableOpacity
                  style={styles.modalBtnSecondary}
                  onPress={() => setShowAddressModal(false)}
                >
                  <Text style={styles.modalBtnSecondaryText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalBtnPrimary}
                  onPress={() => {
                    if (draftAddress.trim()) {
                      setProfileAddress(draftAddress.trim());
                    }
                    setShowAddressModal(false);
                  }}
                >
                  <Text style={styles.modalBtnPrimaryText}>Simpan</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showScanHistoryModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowScanHistoryModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.verificationCard}>
            <View style={styles.verificationBody}>
              <Text style={styles.productName}>Riwayat Scan QR Asli</Text>
              <Text style={styles.orderDateText}>
                {totalScannedQr} kemasan terverifikasi milikmu
              </Text>
              <View style={{ marginVertical: 12, gap: 8 }}>
                {FRESH_BATCH_HIGHLIGHTS.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.orderDetailItemRow}
                    onPress={() => {
                      setShowScanHistoryModal(false);
                      handleRunVerification(item.batchCode);
                    }}
                  >
                    <View>
                      <Text style={styles.infoValue}>{item.title}</Text>
                      <Text style={styles.orderDateText}>
                        Kode: {item.batchCode}
                      </Text>
                    </View>
                    <Text style={styles.profilVerifiedText}>Terverifikasi</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                style={styles.modalBtnPrimary}
                onPress={() => setShowScanHistoryModal(false)}
              >
                <Text style={styles.modalBtnPrimaryText}>Tutup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={selectedOrder !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.verificationCard}>
            {selectedOrder && (
              <>
                <View
                  style={[
                    styles.verificationStatusBanner,
                    styles.statusBannerSuccess,
                  ]}
                >
                  <View style={styles.statusIconCircleSuccess}>
                    <MaterialIcons
                      name="local-shipping"
                      size={32}
                      color="#ffffff"
                    />
                  </View>
                  <Text style={styles.statusTitleSuccess}>
                    {selectedOrder.invoice_number} •{" "}
                    {ORDER_STATUS_META[selectedOrder.status].label.toUpperCase()}
                  </Text>
                  <Text style={styles.statusSubtitle}>
                    Estimasi Tiba: {selectedOrder.estimated_arrival || "-"}
                  </Text>
                </View>

                <ScrollView
                  style={styles.verificationBody}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.orderSectionTitle}>Status Pengiriman</Text>
                  {ORDER_TIMELINE_STEPS.map((step, index) => {
                    const currentStep =
                      ORDER_STEP_INDEX[selectedOrder.status] ?? 0;
                    const completed = index <= currentStep;
                    return (
                      <View key={step.key} style={styles.orderTimelineRow}>
                        <View
                          style={[
                            styles.orderTimelineDot,
                            completed && styles.orderTimelineDotActive,
                          ]}
                        />
                        <Text
                          style={[
                            styles.orderTimelineLabel,
                            completed && styles.orderTimelineLabelActive,
                          ]}
                        >
                          {step.label}
                        </Text>
                      </View>
                    );
                  })}

                  <Text style={styles.orderSectionTitle}>Detail Item Kopi</Text>
                  {selectedOrder.items.map((item, index) => (
                    <View key={index} style={styles.orderDetailItemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.infoValue}>{item.name}</Text>
                        <Text style={styles.orderDateText}>
                          {[item.grind, item.weight, `${item.qty}x`]
                            .filter(Boolean)
                            .join(" • ")}
                        </Text>
                        {item.batch_code ? (
                          <Text style={styles.orderDateText}>
                            Batch: {item.batch_code}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={styles.infoValue}>
                        {formatRupiah(item.price * item.qty)}
                      </Text>
                    </View>
                  ))}

                  <Text style={styles.orderSectionTitle}>Info Pengiriman</Text>
                  <View style={styles.detailRowsContainer}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Penerima</Text>
                      <Text style={styles.infoValue}>
                        {selectedOrder.customer_name} (
                        {selectedOrder.customer_phone})
                      </Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Alamat</Text>
                      <Text style={[styles.infoValue, { flex: 1, textAlign: "right" }]}>
                        {selectedOrder.customer_address ||
                          selectedOrder.shipping_address ||
                          "-"}
                      </Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Kurir</Text>
                      <Text style={styles.infoValue}>
                        {selectedOrder.courier || "-"}
                      </Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>No. Resi</Text>
                      <Text style={styles.infoValue}>
                        {selectedOrder.tracking_number || "Belum terbit"}
                      </Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Subtotal</Text>
                      <Text style={styles.infoValue}>
                        {formatRupiah(selectedOrder.subtotal)}
                      </Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Ongkir</Text>
                      <Text style={styles.infoValue}>
                        {formatRupiah(selectedOrder.shipping_cost)}
                      </Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.orderInvoiceText}>Total Bayar</Text>
                      <Text style={styles.orderInvoiceText}>
                        {formatRupiah(selectedOrder.grand_total)}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[styles.modalActionButtons, { marginBottom: 16 }]}
                  >
                    <TouchableOpacity
                      style={styles.modalBtnSecondary}
                      onPress={() => setSelectedOrder(null)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.modalBtnSecondaryText}>Tutup</Text>
                    </TouchableOpacity>
                    {selectedOrder.tracking_number ? (
                      <TouchableOpacity
                        style={styles.modalBtnPrimary}
                        onPress={() =>
                          handleCopyTrackingNumber(selectedOrder.tracking_number!)
                        }
                        activeOpacity={0.85}
                      >
                        <Text style={styles.modalBtnPrimaryText}>
                          Salin Resi
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>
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
            <ActivityIndicator size="large" color="#111111" />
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
            color={activeTab === "beranda" ? "#111111" : "#6B7280"}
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
            color={activeTab === "batch" ? "#111111" : "#6B7280"}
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
          onPress={() => {
            setOrderLoading(true);
            setActiveTab("pesanan");
          }}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name="local-shipping"
            size={24}
            color={activeTab === "pesanan" ? "#111111" : "#6B7280"}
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
            color={activeTab === "profil" ? "#111111" : "#6B7280"}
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

      <CustomDialog
        visible={showLogoutDialog}
        icon="logout"
        iconTone="danger"
        title="Keluar Akun?"
        description="Anda akan keluar dari akun Kopi Anom di perangkat ini dan perlu masuk kembali untuk melihat pesanan."
        cancelLabel="Batal"
        confirmLabel="Keluar"
        onCancel={() => setShowLogoutDialog(false)}
        onConfirm={() => {
          void confirmLogout();
        }}
      />

      <CustomDialog
        visible={cameraDialog.visible}
        icon="photo-camera"
        iconTone="warning"
        title={cameraDialog.title}
        description={cameraDialog.description}
        cancelLabel={cameraDialog.canOpenSettings ? "Batal" : undefined}
        confirmLabel={
          cameraDialog.canOpenSettings ? "Buka Pengaturan" : "Mengerti"
        }
        onCancel={() =>
          setCameraDialog((prev) => ({ ...prev, visible: false }))
        }
        onConfirm={() => {
          const openSettings = cameraDialog.canOpenSettings;
          setCameraDialog((prev) => ({ ...prev, visible: false }));
          if (openSettings) {
            void Linking.openSettings();
          }
        }}
      />
    </SafeAreaView>
  );
}
