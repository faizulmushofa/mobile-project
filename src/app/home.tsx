import {
  PaymentMethodId,
  PaymentSimulationModal,
  VoucherPickerSheet,
} from "@/components/checkout-modals";
import { CustomDialog } from "@/components/custom-dialog";
import { useToast } from "@/components/custom-toast";
import {
  CustomMixBottomSheet,
  CustomMixPreset,
  QuickOrderBottomSheet,
  QuickOrderProduct,
} from "@/components/order-bottom-sheets";
import { useAuth } from "@/hooks/use-auth";
import { fetchAllBatches } from "@/services/batch-service";
import {
  requestNotificationPermission,
  sendInstantNotification,
  subscribeHomeNotificationIntent,
} from "@/services/notification-service";
import { createOrder, fetchMyOrders } from "@/services/order-service";
import {
  fetchMyStamps,
  ProductCodeStampItem,
  QrVerifyResponse,
  StampSlotItem,
  verifyQrCode,
} from "@/services/stamp-service";
import {
  claimStampVoucher,
  fetchMyVouchers,
  validateVoucherCode,
  VoucherItem,
} from "@/services/voucher-service";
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
  const [enableTorch, setEnableTorch] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [showVerificationModal, setShowVerificationModal] = useState<boolean>(false);
  const [batches, setBatches] = useState<CoffeeBatch[]>([]);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [pesananSubTab, setPesananSubTab] = useState<
    "keranjang" | "pengiriman" | "selesai"
  >("keranjang");
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderLoading, setOrderLoading] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cartItems, setCartItems] = useState<
    {
      id: string;
      title: string;
      grind: string;
      price: number;
      qty: number;
      batchCode: string | null;
      imageUrl: string;
      selected: boolean;
    }[]
  >([
    {
      id: "init-1",
      title: "Arabica Malang",
      grind: "Halus - Tubruk",
      price: 85000,
      qty: 1,
      batchCode: "ANOM-04-ARG",
      imageUrl: "https://kopianom.my.id/images/arabica.jpeg",
      selected: true,
    },
    {
      id: "init-2",
      title: "Fine Robusta",
      grind: "Biji Utuh",
      price: 65000,
      qty: 1,
      batchCode: "ANOM-04-ROB",
      imageUrl: "https://kopianom.my.id/images/robusta.jpeg",
      selected: false,
    },
  ]);
  const [redeemInput, setRedeemInput] = useState<string>("");
  const [validatingVoucher, setValidatingVoucher] = useState<boolean>(false);
  const [activeVoucher, setActiveVoucher] = useState<VoucherItem | null>(null);
  const [myVouchers, setMyVouchers] = useState<VoucherItem[]>([]);
  const [showVoucherPicker, setShowVoucherPicker] = useState<boolean>(false);
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [paymentStep, setPaymentStep] = useState<
    "method" | "invoice" | "success"
  >("method");
  const [submittingCheckout, setSubmittingCheckout] = useState<boolean>(false);
  const [createdInvoice, setCreatedInvoice] = useState<string | null>(null);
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
  const [showStampSheet, setShowStampSheet] = useState<boolean>(false);
  const [stampSlots, setStampSlots] = useState<StampSlotItem[]>([]);
  const [stampsCount, setStampsCount] = useState<number>(0);
  const [totalScannedQrCount, setTotalScannedQrCount] = useState<number>(0);
  const [claimingReward, setClaimingReward] = useState<boolean>(false);
  const [qrVerifyResult, setQrVerifyResult] =
    useState<QrVerifyResponse | null>(null);
  const [showManualQrModal, setShowManualQrModal] = useState<boolean>(false);
  const [manualQrCode, setManualQrCode] = useState<string>("");
  const [quickOrderProduct, setQuickOrderProduct] =
    useState<QuickOrderProduct | null>(null);
  const [showCustomMixSheet, setShowCustomMixSheet] = useState<boolean>(false);
  const [favoriteMix, setFavoriteMix] = useState<CustomMixPreset>({
    arabicaPct: 70,
    robustaPct: 30,
    grind: "Halus - Tubruk",
  });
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
          verifyQrCode(intent.batchCode)
            .then((res) => {
              setQrVerifyResult(res);
              setShowVerificationModal(true);
            })
            .catch((error: Error) => {
              showToast(
                error.message ||
                  "Kode barcode tidak terdaftar di sistem Kopi Anom.",
                "error"
              );
            });
        }
      }
    });
  }, [showToast]);

  const mapProductCodesToSlots = (
    codes: ProductCodeStampItem[] = []
  ): StampSlotItem[] =>
    codes.map((item) => {
      let scannedAt = "Terverifikasi";
      if (item.claimed_at) {
        const d = new Date(item.claimed_at);
        if (!Number.isNaN(d.getTime())) {
          scannedAt = d.toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          });
        }
      }
      return {
        batch_code: item.batch_kode || item.unique_code,
        scanned_at: scannedAt,
      };
    });

  useEffect(() => {
    let isMounted = true;
    if (!user || (activeTab !== "beranda" && activeTab !== "profil" && activeTab !== "pesanan")) {
      return;
    }

    fetchMyStamps()
      .then((res) => {
        if (isMounted) {
          const codes = res.product_codes ?? [];
          setStampSlots(mapProductCodesToSlots(codes));
          setStampsCount(res.stamps_count ?? codes.length);
          setTotalScannedQrCount(codes.length);
        }
      })
      .catch(() => {
        // biarkan 0 jika endpoint belum tersedia
      });

    fetchMyVouchers()
      .then((list) => {
        if (isMounted) {
          setMyVouchers(list);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [user, activeTab]);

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

    verifyQrCode(codeToVerify)
      .then((res) => {
        setQrVerifyResult(res);
        setShowVerificationModal(true);

        if (user && res.status === "verified_guest") {
          showToast(
            "Sesi login habis. Silakan masuk ulang untuk klaim stempel.",
            "error"
          );
          return;
        }

        if (typeof res.stamps_count === "number") {
          setStampsCount(res.stamps_count);
        }

        if (user) {
          fetchMyStamps()
            .then((stampRes) => {
              const codes = stampRes.product_codes ?? [];
              setStampSlots(mapProductCodesToSlots(codes));
              setStampsCount(stampRes.stamps_count ?? codes.length);
              setTotalScannedQrCount(codes.length);
            })
            .catch(() => {});
        }

        if (
          res.status === "verified_first_time" ||
          res.status === "already_owned" ||
          res.status === "verified_guest"
        ) {
          const nextScanCount = scanCount + 1;
          setScanCount(nextScanCount);

          if (res.batch) {
            void sendInstantNotification(
              res.status === "verified_first_time"
                ? "+1 Stempel Kopi Asli!"
                : "Produk Terverifikasi Asli",
              `${res.batch.title} (${res.batch.kode}) dari ${res.batch.lokasi} terverifikasi.`,
              {
                screen: "/home",
                tab: "batch",
                batchCode: res.batch.kode,
                status: "AUTHENTIC",
              }
            ).catch(() => {});
          }
        }
      })
      .catch((error: Error) => {
        showToast(
          error.message || "Gagal memverifikasi QR. Periksa koneksi Anda.",
          "error"
        );
        setScanned(false);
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

  const handleAddToCart = (
    coffeeTitle: string,
    options?: {
      price?: number;
      qty?: number;
      grind?: string;
      batchCode?: string | null;
      imageUrl?: string;
    }
  ) => {
    const qty = options?.qty ?? 1;
    const price = options?.price ?? 85000;
    const grind = options?.grind ?? "Halus - Tubruk";
    const batchCode = options?.batchCode ?? null;
    const imageUrl =
      options?.imageUrl || "https://kopianom.my.id/images/arabica.jpeg";

    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (item) =>
          item.title === coffeeTitle &&
          item.grind === grind &&
          item.batchCode === batchCode
      );
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx
            ? { ...item, qty: item.qty + qty, selected: true }
            : item
        );
      }
      return [
        {
          id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: coffeeTitle,
          grind,
          price,
          qty,
          batchCode,
          imageUrl,
          selected: true,
        },
        ...prev,
      ];
    });
    showToast(`${qty}× ${coffeeTitle} masuk ke Keranjang.`, "success");
  };

  const cartCount = cartItems.reduce((sum, item) => sum + item.qty, 0);
  const selectedCartItems = cartItems.filter((item) => item.selected);
  const allCartSelected =
    cartItems.length > 0 && selectedCartItems.length === cartItems.length;
  const cartSubtotal = selectedCartItems.reduce(
    (sum, item) => sum + item.price * item.qty,
    0
  );
  const shippingFlatFee = selectedCartItems.length > 0 ? 10000 : 0;
  const voucherDiscount = activeVoucher
    ? Math.min(activeVoucher.discount_amount, cartSubtotal + shippingFlatFee)
    : 0;
  const cartGrandTotal = Math.max(
    0,
    cartSubtotal + shippingFlatFee - voucherDiscount
  );

  const handleApplyRedeemCode = async () => {
    const clean = redeemInput.trim().toUpperCase();
    if (!clean) {
      showToast("Masukkan kode redeem terlebih dahulu.", "error");
      return;
    }
    setValidatingVoucher(true);
    try {
      const voucher = await validateVoucherCode(clean, cartSubtotal);
      setActiveVoucher(voucher);
      setRedeemInput("");
      showToast(`Kode ${voucher.code} berhasil diterapkan!`, "success");
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Kode voucher tidak valid.",
        "error"
      );
    } finally {
      setValidatingVoucher(false);
    }
  };

  const handleSimulatePaymentCheckout = async (method: PaymentMethodId) => {
    if (!user) {
      setShowPaymentModal(false);
      showToast("Masuk akun terlebih dahulu untuk melanjutkan pembayaran.", "error");
      router.replace("/");
      return;
    }
    if (selectedCartItems.length === 0) return;

    setSubmittingCheckout(true);
    try {
      const courierLabel =
        method === "cod"
          ? "Kurir Lokal Malang (COD)"
          : method === "va"
            ? "J&T Express (VA Lunas)"
            : "J&T Express (QRIS Lunas)";
      const created = await createOrder({
        customer_name: profileName,
        customer_phone: profilePhone,
        customer_address: profileAddress,
        customer_postal_code: "65141",
        shipping_cost: shippingFlatFee,
        voucher_code: activeVoucher?.code ?? null,
        discount_amount: voucherDiscount,
        payment_method: method,
        courier: courierLabel,
        estimated_arrival: "1-2 hari",
        source: "mobile",
        items: selectedCartItems.map((item) => ({
          name: item.title,
          grind: item.grind,
          weight: "200g",
          price: item.price,
          qty: item.qty,
          batch_code: item.batchCode,
        })),
      });

      setOrders((prev) => [created, ...prev]);
      setCartItems((prev) => prev.filter((item) => !item.selected));
      if (activeVoucher) {
        setMyVouchers((prev) =>
          prev.filter((v) => v.code !== activeVoucher.code)
        );
        setActiveVoucher(null);
      }
      setCreatedInvoice(created.invoice_number);
      setPaymentStep("success");
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Gagal memproses pesanan.",
        "error"
      );
    } finally {
      setSubmittingCheckout(false);
    }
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
  const currentHour = new Date().getHours();
  const greetingPrefix =
    currentHour >= 4 && currentHour < 11
      ? "Selamat Pagi"
      : currentHour >= 11 && currentHour < 15
        ? "Selamat Siang"
        : currentHour >= 15 && currentHour < 18
          ? "Selamat Sore"
          : "Selamat Malam";
  const stampCount = user ? Math.min(Math.max(stampsCount, stampSlots.length), 5) : 0;
  const totalScannedQr = user ? Math.max(totalScannedQrCount, scanCount) : 0;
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
              ? `${greetingPrefix}, ${firstName}`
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
                  setPesananSubTab("keranjang");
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
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                if (!user) {
                  router.replace("/");
                } else {
                  setShowStampSheet(true);
                }
              }}
              style={[
                styles.loyaltyCard,
                user && stampCount >= 5 ? styles.loyaltyCardFull : null,
              ]}
            >
              <View style={styles.loyaltyTopRow}>
                <View style={styles.loyaltyLeftRow}>
                  <View style={styles.loyaltyCheckCircle}>
                    <MaterialIcons
                      name={!user ? "qr-code-2" : "check"}
                      size={17}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={styles.loyaltyTextCol}>
                    <Text style={styles.loyaltyTitle} numberOfLines={1}>
                      {!user
                        ? "Kumpulkan Stempel Asli"
                        : stampCount >= 5
                          ? "5 / 5 Penuh!"
                          : `${stampCount} / 5 Stempel Asli`}
                    </Text>
                    <Text style={styles.loyaltySubtitle} numberOfLines={1}>
                      {!user
                        ? "Masuk & scan QR untuk gratis 200g"
                        : stampCount === 0
                          ? "Scan QR kemasan untuk mulai"
                          : stampCount < 5
                            ? `Kurang ${5 - stampCount} lagi gratis 200g`
                            : "Tukar gratis 200g / 65rb"}
                    </Text>
                  </View>
                </View>

                <View style={styles.loyaltyRightRow}>
                  {user && stampCount >= 5 ? (
                    <View style={styles.loyaltyClaimBadge}>
                      <Text style={styles.loyaltyClaimBadgeText}>Klaim</Text>
                    </View>
                  ) : user ? (
                    <View style={styles.loyaltyDotsRow}>
                      {[0, 1, 2, 3, 4].map((idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.loyaltyDot,
                            idx < stampCount && styles.loyaltyDotFilled,
                          ]}
                        />
                      ))}
                    </View>
                  ) : null}
                  <MaterialIcons
                    name="chevron-right"
                    size={18}
                    color="#9CA3AF"
                  />
                </View>
              </View>
            </TouchableOpacity>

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
                      onPress={() => {
                        const stockMatch =
                          item.pillText.match(/SISA\s+(\d+)/i);
                        setQuickOrderProduct({
                          title: item.title,
                          batchCode: item.batchCode,
                          price: item.price,
                          stockRemaining: stockMatch
                            ? Number(stockMatch[1])
                            : 14,
                          imageUrl: item.imageUrl,
                        });
                      }}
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
                  onPress={() => setShowCustomMixSheet(true)}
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
                        onPress={() =>
                          router.push({
                            pathname: "/batch-detail",
                            params: { kode: batch.batchCode },
                          })
                        }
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
                          onPress={() =>
                            setQuickOrderProduct({
                              title: batch.coffeeName,
                              batchCode: batch.batchCode,
                              price: batch.price ?? 85000,
                              stockRemaining: batch.stockRemaining ?? 14,
                              imageUrl:
                                batch.thumbnailUrl ||
                                "https://kopianom.my.id/images/arabica.jpeg",
                            })
                          }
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
            <View style={styles.segmentedBar}>
              {(
                [
                  {
                    key: "keranjang",
                    label:
                      cartCount > 0 ? `Keranjang (${cartCount})` : "Keranjang",
                  },
                  {
                    key: "pengiriman",
                    label: (() => {
                      const activeCount = orders.filter(
                        (o) =>
                          o.status !== "delivered" && o.status !== "cancelled"
                      ).length;
                      return activeCount > 0
                        ? `Pengiriman (${activeCount})`
                        : "Pengiriman";
                    })(),
                  },
                  { key: "selesai", label: "Selesai" },
                ] as const
              ).map((tab) => {
                const isActive = pesananSubTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[
                      styles.segmentedTab,
                      isActive && styles.segmentedTabActive,
                    ]}
                    activeOpacity={0.85}
                    onPress={() => setPesananSubTab(tab.key)}
                  >
                    <Text
                      style={[
                        styles.segmentedTabText,
                        isActive && styles.segmentedTabTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {pesananSubTab === "keranjang" ? (
              cartItems.length === 0 ? (
                <View style={styles.emptyResultCard}>
                  <View style={styles.emptyResultIconWrapper}>
                    <MaterialIcons
                      name="shopping-bag"
                      size={36}
                      color="#9CA3AF"
                    />
                  </View>
                  <Text style={styles.emptyResultTitle}>
                    Keranjang masih kosong
                  </Text>
                  <Text style={styles.emptyResultText}>
                    Pilih batch kopi segar atau racik Custom Mix favoritmu di
                    Beranda.
                  </Text>
                  <TouchableOpacity
                    style={styles.orderEmptyBtn}
                    activeOpacity={0.85}
                    onPress={() => setActiveTab("beranda")}
                  >
                    <Text style={styles.orderEmptyBtnText}>
                      Jelajahi Katalog Kopi
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View>
                  <View style={styles.cartBulkRow}>
                    <TouchableOpacity
                      style={styles.cartSelectAllBtn}
                      activeOpacity={0.8}
                      onPress={() =>
                        setCartItems((prev) =>
                          prev.map((item) => ({
                            ...item,
                            selected: !allCartSelected,
                          }))
                        )
                      }
                    >
                      <View
                        style={[
                          styles.cartCheckbox,
                          allCartSelected && styles.cartCheckboxChecked,
                        ]}
                      >
                        {allCartSelected && (
                          <MaterialIcons
                            name="check"
                            size={14}
                            color="#FFFFFF"
                          />
                        )}
                      </View>
                      <Text style={styles.cartSelectAllText}>Pilih Semua</Text>
                    </TouchableOpacity>

                    {selectedCartItems.length > 0 && (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => {
                          setCartItems((prev) =>
                            prev.filter((item) => !item.selected)
                          );
                          showToast("Item terpilih dihapus", "success");
                        }}
                      >
                        <Text style={styles.cartDeleteSelectedText}>
                          Hapus Terpilih
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {cartItems.map((item) => (
                    <View key={item.id} style={styles.cartItemCard}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() =>
                          setCartItems((prev) =>
                            prev.map((it) =>
                              it.id === item.id
                                ? { ...it, selected: !it.selected }
                                : it
                            )
                          )
                        }
                      >
                        <View
                          style={[
                            styles.cartCheckbox,
                            item.selected && styles.cartCheckboxChecked,
                          ]}
                        >
                          {item.selected && (
                            <MaterialIcons
                              name="check"
                              size={14}
                              color="#FFFFFF"
                            />
                          )}
                        </View>
                      </TouchableOpacity>

                      <Image
                        source={{ uri: item.imageUrl }}
                        style={styles.cartItemThumb}
                        contentFit="cover"
                      />

                      <View style={styles.cartItemBody}>
                        <Text style={styles.cartItemTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.cartItemMeta} numberOfLines={1}>
                          {item.grind} • 200g
                        </Text>
                        <View style={styles.cartItemBottomRow}>
                          <Text style={styles.cartItemPrice}>
                            {formatRupiah(item.price * item.qty)}
                          </Text>
                          <View style={styles.cartStepper}>
                            <TouchableOpacity
                              style={styles.cartStepBtn}
                              onPress={() =>
                                setCartItems((prev) =>
                                  prev.map((it) =>
                                    it.id === item.id
                                      ? { ...it, qty: Math.max(1, it.qty - 1) }
                                      : it
                                  )
                                )
                              }
                            >
                              <Text style={styles.cartStepBtnText}>−</Text>
                            </TouchableOpacity>
                            <Text style={styles.cartStepQty}>{item.qty}</Text>
                            <TouchableOpacity
                              style={styles.cartStepBtn}
                              onPress={() =>
                                setCartItems((prev) =>
                                  prev.map((it) =>
                                    it.id === item.id
                                      ? { ...it, qty: it.qty + 1 }
                                      : it
                                  )
                                )
                              }
                            >
                              <Text style={styles.cartStepBtnText}>+</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    </View>
                  ))}

                  {/* Voucher & Kode Redeem */}
                  <View style={styles.voucherBox}>
                    <Text style={styles.voucherBoxTitle}>
                      Voucher &amp; Kode Redeem
                    </Text>

                    <View style={styles.voucherInputRow}>
                      <TextInput
                        style={styles.voucherInput}
                        value={redeemInput}
                        onChangeText={setRedeemInput}
                        placeholder="Masukkan kode redeem (cth: NGOPIMALANG)"
                        placeholderTextColor="#9CA3AF"
                        autoCapitalize="characters"
                        autoCorrect={false}
                      />
                      <TouchableOpacity
                        style={[
                          styles.voucherApplyBtn,
                          validatingVoucher && { opacity: 0.7 },
                        ]}
                        activeOpacity={0.85}
                        disabled={validatingVoucher}
                        onPress={() => void handleApplyRedeemCode()}
                      >
                        <Text style={styles.voucherApplyText}>
                          {validatingVoucher ? "..." : "Pakai"}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={styles.voucherPickerLink}
                      activeOpacity={0.8}
                      onPress={() => setShowVoucherPicker(true)}
                    >
                      <Text style={styles.voucherPickerLinkText}>
                        Pilih Voucher Stempel Saya ({myVouchers.length})
                      </Text>
                      <MaterialIcons
                        name="chevron-right"
                        size={18}
                        color="#1F6E43"
                      />
                    </TouchableOpacity>

                    {activeVoucher && (
                      <View style={styles.activeVoucherPill}>
                        <Text style={styles.activeVoucherPillText}>
                          ✓ {activeVoucher.code} • Hemat{" "}
                          {formatRupiah(voucherDiscount)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => setActiveVoucher(null)}
                          hitSlop={8}
                        >
                          <MaterialIcons
                            name="close"
                            size={16}
                            color="#FFFFFF"
                          />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {/* Ringkasan Harga */}
                  <View style={styles.cartSummaryCard}>
                    <View style={styles.cartSummaryRow}>
                      <Text style={styles.cartSummaryLabel}>
                        Subtotal ({selectedCartItems.length} item)
                      </Text>
                      <Text style={styles.cartSummaryValue}>
                        {formatRupiah(cartSubtotal)}
                      </Text>
                    </View>
                    <View style={styles.cartSummaryRow}>
                      <Text style={styles.cartSummaryLabel}>Ongkir Malang</Text>
                      <Text style={styles.cartSummaryValue}>
                        {formatRupiah(shippingFlatFee)}
                      </Text>
                    </View>
                    {voucherDiscount > 0 && (
                      <View style={styles.cartSummaryRow}>
                        <Text style={styles.cartSummaryLabel}>
                          Diskon Voucher
                        </Text>
                        <Text style={styles.cartSummaryDiscount}>
                          −{formatRupiah(voucherDiscount)}
                        </Text>
                      </View>
                    )}
                    <View style={styles.cartSummaryTotalRow}>
                      <Text style={styles.cartSummaryTotalLabel}>
                        Total Akhir
                      </Text>
                      <Text style={styles.cartSummaryTotalValue}>
                        {formatRupiah(cartGrandTotal)}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.cartCheckoutBtn,
                        selectedCartItems.length === 0 &&
                          styles.cartCheckoutBtnDisabled,
                      ]}
                      activeOpacity={0.85}
                      disabled={selectedCartItems.length === 0}
                      onPress={() => {
                        setPaymentStep("method");
                        setCreatedInvoice(null);
                        setShowPaymentModal(true);
                      }}
                    >
                      <Text style={styles.cartCheckoutBtnText}>
                        Lanjut Pembayaran →
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )
            ) : orderLoading ? (
              <View style={styles.emptyResultCard}>
                <ActivityIndicator size="large" color="#111111" />
                <Text style={styles.emptyResultTitle}>Memuat Pesanan...</Text>
              </View>
            ) : orders.filter((order) =>
                pesananSubTab === "pengiriman"
                  ? order.status !== "delivered" && order.status !== "cancelled"
                  : order.status === "delivered" || order.status === "cancelled"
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
                  {pesananSubTab === "pengiriman"
                    ? "Belum ada pengiriman aktif"
                    : "Belum ada pesanan selesai"}
                </Text>
                <Text style={styles.emptyResultText}>
                  {orderError ||
                    "Pesanan kopi Anda akan tampil di sini lengkap dengan nomor resi dan status pengiriman."}
                </Text>
                <TouchableOpacity
                  style={styles.orderEmptyBtn}
                  activeOpacity={0.85}
                  onPress={() => setPesananSubTab("keranjang")}
                >
                  <Text style={styles.orderEmptyBtnText}>
                    Lihat Keranjang
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              orders
                .filter((order) =>
                  pesananSubTab === "pengiriman"
                    ? order.status !== "delivered" &&
                      order.status !== "cancelled"
                    : order.status === "delivered" ||
                      order.status === "cancelled"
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
                  {stampCount} / 5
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
                    Racikan Favorit:{"\n"}
                    {favoriteMix.arabicaPct}% Arabica : {favoriteMix.robustaPct}
                    % Robusta
                  </Text>
                  <Text style={styles.profilMenuSubtitle}>
                    Giling {favoriteMix.grind} • 200g
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.profilMenuPesanBtn}
                  activeOpacity={0.85}
                  onPress={() =>
                    handleAddToCart(
                      `Racikan Favorit (${favoriteMix.arabicaPct}% Arabica : ${favoriteMix.robustaPct}% Robusta)`
                    )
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
          <View style={styles.verifyModalCard}>
            {qrVerifyResult?.status === "verified_first_time" && (
              <>
                <View style={styles.verifyHeroWrap}>
                  <View style={styles.verifyIconCircleGreen}>
                    <MaterialIcons
                      name="verified-user"
                      size={32}
                      color="#1F6E43"
                    />
                  </View>
                  <View style={styles.verifyBadgeGreen}>
                    <Text style={styles.verifyBadgeGreenText}>
                      +1 Stempel Masuk ke Akunmu
                    </Text>
                  </View>
                  <Text style={styles.verifyTitle}>
                    100% Kopi Asli Terverifikasi!
                  </Text>
                </View>

                {qrVerifyResult.batch && (
                  <View style={styles.verifyBatchBox}>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Nama Kopi</Text>
                      <Text style={styles.verifyBatchValue}>
                        {qrVerifyResult.batch.title}
                      </Text>
                    </View>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Kode Unik</Text>
                      <Text style={styles.verifyBatchCode}>
                        {qrVerifyResult.unique_code || qrVerifyResult.batch.kode}
                      </Text>
                    </View>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Asal Desa</Text>
                      <Text style={styles.verifyBatchValue}>
                        {qrVerifyResult.batch.lokasi}
                      </Text>
                    </View>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Tgl Sangrai</Text>
                      <Text style={styles.verifyBatchValue}>
                        {qrVerifyResult.batch.tanggal_roasting}
                      </Text>
                    </View>
                  </View>
                )}

                <View style={styles.verifyBtnCol}>
                  <TouchableOpacity
                    style={styles.verifyBtnPrimaryDark}
                    activeOpacity={0.85}
                    onPress={() => {
                      const batchKode = qrVerifyResult.batch?.kode;
                      setShowVerificationModal(false);
                      if (batchKode) {
                        router.push({
                          pathname: "/batch-detail",
                          params: { kode: batchKode },
                        });
                      } else {
                        setBatchLoading(true);
                        setActiveTab("batch");
                      }
                    }}
                  >
                    <Text style={styles.verifyBtnPrimaryText}>
                      Lihat Paspor Batch
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.verifyBtnOutline}
                    activeOpacity={0.8}
                    onPress={() => {
                      setShowVerificationModal(false);
                      setActiveTab("beranda");
                    }}
                  >
                    <Text style={styles.verifyBtnOutlineText}>
                      Kembali ke Beranda
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {(qrVerifyResult?.status === "already_owned" ||
              qrVerifyResult?.status === "verified_guest") && (
              <>
                <View style={styles.verifyHeroWrap}>
                  <View style={styles.verifyIconCircleGreen}>
                    <MaterialIcons
                      name="check-circle"
                      size={32}
                      color="#1F6E43"
                    />
                  </View>
                  <View style={styles.verifyBadgeGreen}>
                    <Text style={styles.verifyBadgeGreenText}>
                      Produk Asli Terverifikasi
                    </Text>
                  </View>
                  <Text style={styles.verifyTitle}>
                    {qrVerifyResult.batch?.title || "Kopi Anom Asli"}
                  </Text>
                  <Text style={styles.verifySubtitle}>
                    {qrVerifyResult.status === "verified_guest"
                      ? "Kemasan ini resmi dari Kopi Anom. Masuk ke akunmu untuk klaim stempel."
                      : "Kemasan ini sudah tercatat di akunmu dan aman dikonsumsi."}
                  </Text>
                </View>

                {qrVerifyResult.batch && (
                  <View style={styles.verifyBatchBox}>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Kode Unik</Text>
                      <Text style={styles.verifyBatchCode}>
                        {qrVerifyResult.unique_code || qrVerifyResult.batch.kode}
                      </Text>
                    </View>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Asal Desa</Text>
                      <Text style={styles.verifyBatchValue}>
                        {qrVerifyResult.batch.lokasi}
                      </Text>
                    </View>
                    <View style={styles.verifyBatchRow}>
                      <Text style={styles.verifyBatchLabel}>Tgl Sangrai</Text>
                      <Text style={styles.verifyBatchValue}>
                        {qrVerifyResult.batch.tanggal_roasting}
                      </Text>
                    </View>
                  </View>
                )}

                <View style={styles.verifyBtnCol}>
                  <TouchableOpacity
                    style={styles.verifyBtnPrimaryDark}
                    activeOpacity={0.85}
                    onPress={() => {
                      const batchKode = qrVerifyResult.batch?.kode;
                      setShowVerificationModal(false);
                      if (batchKode) {
                        router.push({
                          pathname: "/batch-detail",
                          params: { kode: batchKode },
                        });
                      } else {
                        setBatchLoading(true);
                        setActiveTab("batch");
                      }
                    }}
                  >
                    <Text style={styles.verifyBtnPrimaryText}>
                      Buka Paspor Batch
                    </Text>
                  </TouchableOpacity>

                  {qrVerifyResult.status === "verified_guest" ? (
                    <TouchableOpacity
                      style={styles.verifyBtnOutline}
                      activeOpacity={0.8}
                      onPress={() => {
                        setShowVerificationModal(false);
                        router.replace("/");
                      }}
                    >
                      <Text style={styles.verifyBtnOutlineText}>
                        Masuk untuk Klaim Stempel
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.verifyBtnOutline}
                      activeOpacity={0.8}
                      onPress={() => setShowVerificationModal(false)}
                    >
                      <Text style={styles.verifyBtnOutlineText}>Tutup</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}

            {qrVerifyResult?.status === "duplicate_warning" && (
              <>
                <View style={styles.verifyHeroWrap}>
                  <View style={styles.verifyIconCircleWarn}>
                    <MaterialIcons
                      name="warning-amber"
                      size={32}
                      color="#B45309"
                    />
                  </View>
                  <Text style={styles.verifyTitle}>
                    Peringatan: Kode Sudah Pernah Diklaim
                  </Text>
                  <Text style={styles.verifySubtitle}>
                    Kode ini sudah diverifikasi sebelumnya oleh akun lain (Total
                    pemindaian: {qrVerifyResult.scan_count ?? 2} kali). Waspada
                    produk tiruan atau kemasan bekas.
                  </Text>
                </View>

                <View style={styles.verifyBtnCol}>
                  <TouchableOpacity
                    style={styles.verifyBtnPrimaryGreen}
                    activeOpacity={0.85}
                    onPress={() => {
                      const codeText = qrVerifyResult.unique_code || "-";
                      void Linking.openURL(
                        `https://wa.me/6281234567890?text=${encodeURIComponent(
                          `Halo Admin Kopi Anom, saya ingin melaporkan kode QR duplikat: ${codeText}`
                        )}`
                      ).catch(() => {});
                    }}
                  >
                    <Text style={styles.verifyBtnPrimaryText}>
                      Laporkan ke Admin via WhatsApp
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.verifyBtnOutline}
                    activeOpacity={0.8}
                    onPress={() => {
                      setShowVerificationModal(false);
                      void handleOpenScanner();
                    }}
                  >
                    <Text style={styles.verifyBtnOutlineText}>
                      Scan Kemasan Lain
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {(!qrVerifyResult || qrVerifyResult.status === "invalid") && (
              <>
                <View style={styles.verifyHeroWrap}>
                  <View style={styles.verifyIconCircleError}>
                    <MaterialIcons name="gpp-bad" size={32} color="#DC2626" />
                  </View>
                  <Text style={styles.verifyTitle}>Kode Tidak Terdaftar</Text>
                  <Text style={styles.verifySubtitle}>
                    Pastikan QR berasal dari kemasan resmi Kopi Anom.
                  </Text>
                </View>

                <View style={styles.verifyBtnCol}>
                  <TouchableOpacity
                    style={styles.verifyBtnPrimaryRed}
                    activeOpacity={0.85}
                    onPress={() => {
                      setShowVerificationModal(false);
                      void handleOpenScanner();
                    }}
                  >
                    <Text style={styles.verifyBtnPrimaryText}>Scan Ulang</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.verifyBtnOutline}
                    activeOpacity={0.8}
                    onPress={() => setShowVerificationModal(false)}
                  >
                    <Text style={styles.verifyBtnOutlineText}>Tutup</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={showManualQrModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowManualQrModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.verifyModalCard}>
            <Text style={styles.verifyTitle}>Ketik Kode QR Manual</Text>
            <Text style={[styles.verifySubtitle, { marginBottom: 14 }]}>
              Masukkan kode unik yang tertera di bawah QR kemasan Kopi Anom.
            </Text>
            <TextInput
              style={styles.profilInput}
              value={manualQrCode}
              onChangeText={setManualQrCode}
              placeholder="ANOM-04-ARG-7K9P2"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <View style={styles.verifyBtnCol}>
              <TouchableOpacity
                style={styles.verifyBtnPrimaryDark}
                activeOpacity={0.85}
                onPress={() => {
                  const clean = manualQrCode.trim();
                  if (!clean) {
                    showToast("Masukkan kode QR terlebih dahulu.", "error");
                    return;
                  }
                  setShowManualQrModal(false);
                  setIsCameraOpen(false);
                  setManualQrCode("");
                  handleRunVerification(clean);
                }}
              >
                <Text style={styles.verifyBtnPrimaryText}>Verifikasi Kode</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.verifyBtnOutline}
                activeOpacity={0.8}
                onPress={() => setShowManualQrModal(false)}
              >
                <Text style={styles.verifyBtnOutlineText}>Batal</Text>
              </TouchableOpacity>
            </View>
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

            <View style={{ alignItems: "center" }}>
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

              <TouchableOpacity
                style={styles.cameraManualBtn}
                activeOpacity={0.8}
                onPress={() => setShowManualQrModal(true)}
              >
                <MaterialIcons name="keyboard" size={16} color="#FFFFFF" />
                <Text style={styles.cameraManualBtnText}>
                  Ketik Kode Manual
                </Text>
              </TouchableOpacity>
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

      <Modal
        visible={showStampSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStampSheet(false)}
      >
        <View style={styles.stampSheetBackdrop}>
          <View style={styles.stampSheetCard}>
            <View style={styles.stampSheetHandle} />

            <View style={styles.stampSheetHeader}>
              <Text style={styles.stampSheetTitle}>
                Kartu Stempel Kopi Anom
              </Text>
              <View style={styles.stampSheetPill}>
                <Text style={styles.stampSheetPillText}>
                  {stampCount} / 5
                </Text>
              </View>
            </View>

            <View style={styles.stampSlotGrid}>
              {[0, 1, 2, 3, 4].map((idx) => {
                const slot = stampSlots[idx];
                if (slot) {
                  return (
                    <View key={idx} style={styles.stampSlotFilled}>
                      <MaterialIcons
                        name="check-circle"
                        size={20}
                        color="#1F6E43"
                      />
                      <View>
                        <Text
                          style={styles.stampSlotBatchCode}
                          numberOfLines={1}
                        >
                          {slot.batch_code}
                        </Text>
                        <Text style={styles.stampSlotDate} numberOfLines={1}>
                          {slot.scanned_at}
                        </Text>
                      </View>
                    </View>
                  );
                }
                return (
                  <View key={idx} style={styles.stampSlotEmpty}>
                    <MaterialIcons
                      name="qr-code-scanner"
                      size={18}
                      color="#9CA3AF"
                    />
                    <Text style={styles.stampSlotEmptyText}>Scan QR</Text>
                  </View>
                );
              })}

              <View style={styles.stampSlotReward}>
                <MaterialIcons
                  name="card-giftcard"
                  size={20}
                  color="#4ADE80"
                />
                <View>
                  <Text style={styles.stampSlotRewardTitle} numberOfLines={1}>
                    Gratis 200g
                  </Text>
                  <Text style={styles.stampSlotRewardSub} numberOfLines={1}>
                    Pot. 65rb
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.stampRulesBox}>
              <Text style={styles.stampRulesText}>
                • 1 QR kemasan asli = 1 stempel (hanya bisa diklaim 1 kali)
              </Text>
              <Text style={styles.stampRulesText}>
                • 5 stempel = Gratis 1 Pouch 200g (Arabica/Robusta) atau Potongan
                Rp 65.000 untuk varian lainnya.
              </Text>
            </View>

            {stampCount < 5 ? (
              <TouchableOpacity
                style={styles.stampPrimaryBtnDark}
                activeOpacity={0.85}
                onPress={() => {
                  setShowStampSheet(false);
                  void handleOpenScanner();
                }}
              >
                <MaterialIcons
                  name="qr-code-scanner"
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.stampPrimaryBtnText}>
                  Scan QR Kemasan Sekarang
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  styles.stampPrimaryBtnGreen,
                  claimingReward && { opacity: 0.7 },
                ]}
                activeOpacity={0.85}
                disabled={claimingReward}
                onPress={async () => {
                  setClaimingReward(true);
                  try {
                    const res = await claimStampVoucher();
                    setStampsCount(res.stamps_count ?? 0);
                    setMyVouchers((prev) => [res.voucher, ...prev]);
                    setShowStampSheet(false);
                    showToast(
                      res.message ||
                        "Voucher Gratis 200g (Rp 65.000) tersimpan! Bisa langsung dipakai di Keranjang.",
                      "success"
                    );
                  } catch (err: unknown) {
                    const msg =
                      err instanceof Error
                        ? err.message
                        : "Gagal menukar stempel menjadi voucher.";
                    showToast(msg, "error");
                  } finally {
                    setClaimingReward(false);
                  }
                }}
              >
                <Text style={styles.stampPrimaryBtnText}>
                  {claimingReward
                    ? "Memproses Klaim..."
                    : "Tukar Jadi Voucher Gratis 200g →"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      <QuickOrderBottomSheet
        visible={quickOrderProduct !== null}
        product={quickOrderProduct}
        onClose={() => setQuickOrderProduct(null)}
        onConfirm={({ product, grind, qty }) => {
          setQuickOrderProduct(null);
          void handleAddToCart(product.title, {
            price: product.price,
            qty,
            grind,
            batchCode: product.batchCode,
          });
        }}
      />

      <CustomMixBottomSheet
        visible={showCustomMixSheet}
        initialPreset={favoriteMix}
        onClose={() => setShowCustomMixSheet(false)}
        onConfirm={({
          arabicaPct,
          robustaPct,
          grind,
          qty,
          totalPrice,
          saveAsFavorite,
        }) => {
          if (saveAsFavorite) {
            setFavoriteMix({ arabicaPct, robustaPct, grind });
          }
          setShowCustomMixSheet(false);
          const unitPrice = Math.round(totalPrice / Math.max(1, qty));
          void handleAddToCart(
            `Custom Mix ${arabicaPct}% Arabica : ${robustaPct}% Robusta`,
            {
              price: unitPrice,
              qty,
              grind,
              batchCode: null,
            }
          );
        }}
      />

      <VoucherPickerSheet
        visible={showVoucherPicker}
        vouchers={myVouchers}
        onClose={() => setShowVoucherPicker(false)}
        onSelect={(voucher) => {
          setActiveVoucher(voucher);
          setShowVoucherPicker(false);
          showToast(`Voucher ${voucher.code} diterapkan!`, "success");
        }}
      />

      <PaymentSimulationModal
        visible={showPaymentModal}
        totalAmount={cartGrandTotal}
        customerAddress={profileAddress}
        submitting={submittingCheckout}
        step={paymentStep}
        createdInvoice={createdInvoice}
        onSelectStep={setPaymentStep}
        onClose={() => setShowPaymentModal(false)}
        onConfirmPayment={(method) => {
          void handleSimulatePaymentCheckout(method);
        }}
        onGoToShipping={() => {
          setShowPaymentModal(false);
          setPesananSubTab("pengiriman");
          setActiveTab("pesanan");
        }}
        onCopied={(msg) => showToast(msg, "success")}
      />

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
