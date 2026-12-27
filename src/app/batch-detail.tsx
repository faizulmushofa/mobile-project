import { useToast } from "@/components/custom-toast";
import { useAuth } from "@/hooks/use-auth";
import {
  BatchPassportDetail,
  fetchBatchPassport,
} from "@/services/batch-service";
import { createOrder } from "@/services/order-service";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function formatRupiah(value: number): string {
  return `Rp ${value.toLocaleString("id-ID")}`;
}

export default function BatchDetailScreen() {
  const params = useLocalSearchParams<{ kode?: string; batchId?: string }>();
  const batchKey = (params.kode || params.batchId || "").trim();
  const { showToast } = useToast();
  const { user } = useAuth();

  const [passport, setPassport] = useState<BatchPassportDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showOrderModal, setShowOrderModal] = useState<boolean>(false);
  const [qty, setQty] = useState<number>(1);

  const loadPassport = useCallback(async () => {
    if (!batchKey) {
      setError("Kode batch tidak ditemukan.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBatchPassport(batchKey);
      setPassport(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat detail paspor batch."
      );
    } finally {
      setLoading(false);
    }
  }, [batchKey]);

  useEffect(() => {
    let isMounted = true;
    if (!batchKey) {
      return;
    }

    fetchBatchPassport(batchKey)
      .then((data) => {
        if (isMounted) {
          setPassport(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat detail paspor batch."
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [batchKey]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home");
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleBack}
          activeOpacity={0.8}
        >
          <MaterialIcons name="arrow-back" size={20} color="#1E1916" />
        </TouchableOpacity>

        <Text style={styles.headerCode} numberOfLines={1}>
          {passport?.code || batchKey || "PASPOR"}
        </Text>

        <View style={styles.verifiedBadge}>
          <MaterialIcons name="check-circle" size={14} color="#1F6E43" />
          <Text style={styles.verifiedBadgeText}>Terverifikasi</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#1E1916" />
          <Text style={styles.centerText}>Memuat Paspor Batch...</Text>
        </View>
      ) : error || !passport ? (
        <View style={styles.centerBox}>
          <MaterialIcons name="error-outline" size={40} color="#DC2626" />
          <Text style={styles.errorTitle}>Gagal Memuat Paspor</Text>
          <Text style={styles.errorSub}>
            {error || "Data batch tidak ditemukan."}
          </Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => void loadPassport()}
            activeOpacity={0.85}
          >
            <Text style={styles.retryBtnText}>Coba Lagi</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Kartu Sertifikat Utama */}
            <View style={styles.certCard}>
              <Image
                source={{ uri: passport.imageUrl }}
                style={styles.certImage}
                contentFit="cover"
              />
              <View style={styles.certBody}>
                <Text style={styles.certTitle}>{passport.name}</Text>
                <View style={styles.originRow}>
                  <MaterialIcons name="place" size={15} color="#1F6E43" />
                  <Text style={styles.originText}>
                    {passport.origin} • {passport.process}
                  </Text>
                </View>

                <View style={styles.paramGrid}>
                  <View style={styles.paramCell}>
                    <Text style={styles.paramLabel}>Ketinggian</Text>
                    <Text style={styles.paramValue}>{passport.altitude}</Text>
                  </View>
                  <View style={styles.paramCell}>
                    <Text style={styles.paramLabel}>Kadar Air</Text>
                    <Text style={styles.paramValueGreen}>
                      {passport.moisture}
                    </Text>
                  </View>
                  <View style={styles.paramCell}>
                    <Text style={styles.paramLabel}>Tgl Sangrai</Text>
                    <Text style={styles.paramValue}>{passport.roastDate}</Text>
                  </View>
                  <View style={styles.paramCell}>
                    <Text style={styles.paramLabel}>Puncak Rasa</Text>
                    <Text style={styles.paramValue}>
                      {passport.peakFlavorUntil}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Timeline 5 Tahap Vertikal */}
            <Text style={styles.sectionTitle}>Jejak Perjalanan 5 Tahap</Text>
            <View style={styles.timelineWrap}>
              {passport.timeline.map((stage, idx) => {
                const isLast = idx === passport.timeline.length - 1;
                const isStageFive = stage.step === "05" || isLast;
                return (
                  <View key={`${stage.step}-${idx}`} style={styles.timelineRow}>
                    <View style={styles.timelineRail}>
                      <View
                        style={[
                          styles.stepCircle,
                          isStageFive && styles.stepCircleDark,
                        ]}
                      >
                        <Text style={styles.stepCircleText}>{stage.step}</Text>
                      </View>
                      {!isLast && <View style={styles.stepLine} />}
                    </View>

                    <View
                      style={[
                        styles.stageCard,
                        isStageFive && styles.stageCardDark,
                      ]}
                    >
                      {!isStageFive && (
                        <Image
                          source={{ uri: stage.photoUrl }}
                          style={styles.stageImage}
                          contentFit="cover"
                        />
                      )}
                      <View style={styles.stageContent}>
                        <View style={styles.stageMetaRow}>
                          <Text
                            style={[
                              styles.stageDate,
                              isStageFive && styles.stageDateLight,
                            ]}
                          >
                            {stage.date}
                          </Text>
                          <View
                            style={[
                              styles.picPill,
                              isStageFive && styles.picPillDark,
                            ]}
                          >
                            <Text
                              style={[
                                styles.picPillText,
                                isStageFive && styles.picPillTextDark,
                              ]}
                              numberOfLines={1}
                            >
                              {stage.picTag}
                            </Text>
                          </View>
                        </View>

                        <Text
                          style={[
                            styles.stageTitle,
                            isStageFive && styles.stageTitleLight,
                          ]}
                        >
                          {stage.title}
                        </Text>
                        <Text
                          style={[
                            styles.stageDesc,
                            isStageFive && styles.stageDescLight,
                          ]}
                        >
                          {stage.description}
                        </Text>

                        {isStageFive && (
                          <View style={styles.brewBox}>
                            <Text style={styles.brewTitle}>
                              Panduan Seduh Singkat
                            </Text>
                            <Text style={styles.brewItem}>
                              • Tubruk: {passport.brewTubruk}
                            </Text>
                            <Text style={styles.brewItem}>
                              • V60 / Filter: {passport.brewBarista}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Profil Karakter Rasa */}
            <Text style={styles.sectionTitle}>Profil Karakter Rasa</Text>
            <View style={styles.flavorCard}>
              <View style={styles.notesRow}>
                {passport.flavorNotes.map((note, idx) => (
                  <View key={idx} style={styles.notePill}>
                    <Text style={styles.notePillText}>{note}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.scoresList}>
                {passport.scores.map((score) => (
                  <View key={score.label} style={styles.scoreRow}>
                    <View style={styles.scoreLabelRow}>
                      <Text style={styles.scoreLabel}>{score.label}</Text>
                      <Text style={styles.scoreValue}>
                        {score.value.toFixed(1)} / 5
                      </Text>
                    </View>
                    <View style={styles.scoreTrack}>
                      <View
                        style={[
                          styles.scoreFill,
                          { width: `${(score.value / 5) * 100}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.roasterNoteBox}>
                <Text style={styles.roasterNoteLabel}>
                  Catatan {passport.roasterVerifier}
                </Text>
                <Text style={styles.roasterNoteText}>
                  “{passport.roasterNote}”
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Sticky Bottom CTA */}
          <View style={styles.stickyFooter}>
            <View style={styles.footerPriceCol}>
              <Text style={styles.footerPriceLabel}>Harga Batch (200g)</Text>
              <Text style={styles.footerPriceValue}>
                {formatRupiah(passport.price)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.stickyCtaBtn}
              activeOpacity={0.85}
              onPress={() => {
                setQty(1);
                setShowOrderModal(true);
              }}
            >
              <Text style={styles.stickyCtaText}>Pesan Batch Ini →</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Order Modal */}
          <Modal
            visible={showOrderModal}
            transparent
            animationType="fade"
            onRequestClose={() => setShowOrderModal(false)}
          >
            <View style={styles.modalBackdrop}>
              <View style={styles.modalCard}>
                <Text style={styles.modalTitle}>Pesan Cepat Batch</Text>
                <Text style={styles.modalSub}>{passport.name}</Text>

                <View style={styles.qtyRow}>
                  <Text style={styles.qtyLabel}>Jumlah Pouch (200g)</Text>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => setQty((q) => Math.max(1, q - 1))}
                    >
                      <Text style={styles.qtyBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{qty}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => setQty((q) => q + 1)}
                    >
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.modalTotalRow}>
                  <Text style={styles.modalTotalLabel}>Subtotal</Text>
                  <Text style={styles.modalTotalValue}>
                    {formatRupiah(passport.price * qty)}
                  </Text>
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setShowOrderModal(false)}
                  >
                    <Text style={styles.modalCancelText}>Batal</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalConfirmBtn}
                    onPress={async () => {
                      setShowOrderModal(false);
                      if (!user) {
                        showToast(
                          "Masuk akun terlebih dahulu untuk membuat pesanan.",
                          "error"
                        );
                        router.replace("/");
                        return;
                      }
                      try {
                        const created = await createOrder({
                          customer_name: user.name || "Pelanggan Kopi Anom",
                          customer_phone: user.phone || "081234567890",
                          customer_address:
                            "Jl. Merdeka No. 12, Lowokwaru, Malang",
                          customer_postal_code: "65141",
                          shipping_cost: 0,
                          courier: "Kurir Malang / Menunggu Konfirmasi",
                          estimated_arrival: "2-3 hari",
                          source: "mobile",
                          items: [
                            {
                              name: passport.name,
                              grind: "Halus - Tubruk",
                              weight: "200g",
                              price: passport.price,
                              qty,
                              batch_code: passport.code,
                            },
                          ],
                        });
                        showToast(
                          `Pesanan ${created.invoice_number} tersimpan di Pesanan.`,
                          "success"
                        );
                      } catch (err: unknown) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Gagal menyimpan pesanan.",
                          "error"
                        );
                      }
                    }}
                  >
                    <Text style={styles.modalConfirmText}>Tambah Pesanan</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F2F0",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E3",
    justifyContent: "center",
    alignItems: "center",
  },
  headerCode: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: "#1E1916",
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 5,
  },
  verifiedBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#1F6E43",
  },
  centerBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
    gap: 10,
  },
  centerText: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: "600",
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E1916",
  },
  errorSub: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 6,
    backgroundColor: "#1E1916",
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 110,
  },
  certCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E5E3",
    overflow: "hidden",
    marginBottom: 20,
  },
  certImage: {
    width: "100%",
    height: 180,
    backgroundColor: "#E5E5E3",
  },
  certBody: {
    padding: 16,
  },
  certTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#1E1916",
    marginBottom: 6,
  },
  originRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 14,
  },
  originText: {
    fontSize: 12.5,
    color: "#6B7280",
    fontWeight: "600",
  },
  paramGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    backgroundColor: "#F7F6F3",
    borderRadius: 12,
    padding: 12,
  },
  paramCell: {
    width: "47%",
  },
  paramLabel: {
    fontSize: 11,
    color: "#6B7280",
    marginBottom: 2,
  },
  paramValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E1916",
  },
  paramValueGreen: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1F6E43",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
    marginBottom: 12,
  },
  timelineWrap: {
    marginBottom: 18,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
  },
  timelineRail: {
    width: 28,
    alignItems: "center",
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#1F6E43",
    justifyContent: "center",
    alignItems: "center",
  },
  stepCircleDark: {
    backgroundColor: "#1E1916",
  },
  stepCircleText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  stepLine: {
    flex: 1,
    width: 2,
    backgroundColor: "#1F6E43",
    marginVertical: 4,
    opacity: 0.45,
  },
  stageCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E5E3",
    overflow: "hidden",
    marginBottom: 14,
  },
  stageCardDark: {
    backgroundColor: "#1E1916",
    borderColor: "#1E1916",
  },
  stageImage: {
    width: "100%",
    height: 120,
    backgroundColor: "#E5E5E3",
  },
  stageContent: {
    padding: 14,
  },
  stageMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  stageDate: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1F6E43",
  },
  stageDateLight: {
    color: "#4ADE80",
  },
  picPill: {
    backgroundColor: "#F2F2F0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: "62%",
  },
  picPillDark: {
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  picPillText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#4B5563",
  },
  picPillTextDark: {
    color: "#D1D5DB",
  },
  stageTitle: {
    fontSize: 14.5,
    fontWeight: "800",
    color: "#1E1916",
    marginBottom: 4,
  },
  stageTitleLight: {
    color: "#FFFFFF",
  },
  stageDesc: {
    fontSize: 12.5,
    color: "#4B5563",
    lineHeight: 18,
  },
  stageDescLight: {
    color: "#D1D5DB",
  },
  brewBox: {
    marginTop: 12,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  brewTitle: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#4ADE80",
    marginBottom: 2,
  },
  brewItem: {
    fontSize: 12,
    color: "#FFFFFF",
  },
  flavorCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E5E3",
    padding: 16,
    gap: 14,
  },
  notesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  notePill: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  notePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1F6E43",
  },
  scoresList: {
    gap: 10,
  },
  scoreRow: {
    gap: 5,
  },
  scoreLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  scoreLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1E1916",
  },
  scoreValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
  },
  scoreTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: "#F2F2F0",
    overflow: "hidden",
  },
  scoreFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#1F6E43",
  },
  roasterNoteBox: {
    backgroundColor: "#F7F6F3",
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  roasterNoteLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6B7280",
  },
  roasterNoteText: {
    fontSize: 12.5,
    color: "#1E1916",
    lineHeight: 18,
    fontStyle: "italic",
  },
  stickyFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E5E3",
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  footerPriceCol: {
    gap: 2,
  },
  footerPriceLabel: {
    fontSize: 11,
    color: "#6B7280",
  },
  footerPriceValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
  },
  stickyCtaBtn: {
    backgroundColor: "#1E1916",
    paddingHorizontal: 22,
    height: 46,
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
  },
  stickyCtaText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 17, 17, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 22,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E1916",
  },
  modalSub: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 4,
    marginBottom: 16,
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  qtyLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1E1916",
  },
  qtyControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F2F2F0",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
  },
  qtyVal: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E1916",
    minWidth: 20,
    textAlign: "center",
  },
  modalTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E5E3",
    marginBottom: 16,
  },
  modalTotalLabel: {
    fontSize: 13,
    color: "#6B7280",
  },
  modalTotalValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E5E3",
    justifyContent: "center",
    alignItems: "center",
  },
  modalCancelText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1E1916",
  },
  modalConfirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#1E1916",
    justifyContent: "center",
    alignItems: "center",
  },
  modalConfirmText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
