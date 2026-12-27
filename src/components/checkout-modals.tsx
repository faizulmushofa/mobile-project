import { VoucherItem } from "@/services/voucher-service";
import { MaterialIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export type PaymentMethodId = "qris" | "va" | "cod";

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

interface VoucherPickerSheetProps {
  visible: boolean;
  vouchers: VoucherItem[];
  onClose: () => void;
  onSelect: (voucher: VoucherItem) => void;
}

export function VoucherPickerSheet({
  visible,
  vouchers,
  onClose,
  onSelect,
}: VoucherPickerSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={styles.backdropTap}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Voucher Stempel Saya</Text>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <MaterialIcons name="close" size={18} color="#1E1916" />
            </TouchableOpacity>
          </View>

          {vouchers.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialIcons
                name="confirmation-number"
                size={34}
                color="#9CA3AF"
              />
              <Text style={styles.emptyTitle}>Belum ada voucher stempel</Text>
              <Text style={styles.emptySub}>
                Kumpulkan 5 stempel QR kemasan asli untuk ditukar voucher gratis
                200g (Rp 65.000).
              </Text>
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 320 }}
            >
              {vouchers.map((v) => (
                <TouchableOpacity
                  key={v.code}
                  style={styles.voucherCard}
                  activeOpacity={0.85}
                  onPress={() => onSelect(v)}
                >
                  <View style={styles.voucherIconCircle}>
                    <MaterialIcons
                      name="confirmation-number"
                      size={20}
                      color="#1F6E43"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.voucherTitle}>{v.title}</Text>
                    <Text style={styles.voucherCode}>
                      {v.code} • Hemat {formatRupiah(v.discount_amount)}
                    </Text>
                  </View>
                  <View style={styles.voucherUsePill}>
                    <Text style={styles.voucherUseText}>Pakai</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

interface PaymentSimulationModalProps {
  visible: boolean;
  totalAmount: number;
  customerAddress: string;
  submitting: boolean;
  step: "method" | "invoice" | "success";
  createdInvoice: string | null;
  onSelectStep: (step: "method" | "invoice" | "success") => void;
  onClose: () => void;
  onConfirmPayment: (method: PaymentMethodId) => void;
  onGoToShipping: () => void;
  onCopied: (text: string) => void;
}

const PAYMENT_METHODS: {
  id: PaymentMethodId;
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  {
    id: "qris",
    title: "QRIS (Instan)",
    subtitle: "Scan dari GoPay, OVO, Dana, ShopeePay, atau m-Banking",
    icon: "qr-code-2",
  },
  {
    id: "va",
    title: "Virtual Account (BCA / Mandiri)",
    subtitle: "Verifikasi otomatis tanpa perlu kirim bukti transfer",
    icon: "account-balance",
  },
  {
    id: "cod",
    title: "COD (Area Malang)",
    subtitle: "Bayar tunai langsung ke kurir saat kopi tiba",
    icon: "payments",
  },
];

export function PaymentSimulationModal({
  visible,
  totalAmount,
  customerAddress,
  submitting,
  step,
  createdInvoice,
  onSelectStep,
  onClose,
  onConfirmPayment,
  onGoToShipping,
  onCopied,
}: PaymentSimulationModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>("qris");
  const [secondsLeft, setSecondsLeft] = useState<number>(899);

  useEffect(() => {
    if (!visible || step !== "invoice") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, step]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const vaNumber = "8801 0812 3456 7890";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={styles.backdropTap}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={[styles.sheet, { maxHeight: "90%" }]}>
          <View style={styles.handle} />

          {step === "method" && (
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Konfirmasi Pembayaran</Text>
                <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                  <MaterialIcons name="close" size={18} color="#1E1916" />
                </TouchableOpacity>
              </View>

              <View style={styles.addressCard}>
                <View style={styles.addressHeader}>
                  <MaterialIcons name="place" size={16} color="#1F6E43" />
                  <Text style={styles.addressLabel}>Alamat Pengiriman</Text>
                </View>
                <Text style={styles.addressValue}>{customerAddress}</Text>
              </View>

              <Text style={styles.sectionLabel}>Pilih Metode Pembayaran</Text>
              <View style={{ gap: 10, marginBottom: 18 }}>
                {PAYMENT_METHODS.map((m) => {
                  const active = selectedMethod === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[
                        styles.methodCard,
                        active && styles.methodCardActive,
                      ]}
                      activeOpacity={0.85}
                      onPress={() => setSelectedMethod(m.id)}
                    >
                      <View
                        style={[
                          styles.methodIconBox,
                          active && styles.methodIconBoxActive,
                        ]}
                      >
                        <MaterialIcons
                          name={m.icon}
                          size={20}
                          color={active ? "#FFFFFF" : "#1E1916"}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.methodTitle}>{m.title}</Text>
                        <Text style={styles.methodSub}>{m.subtitle}</Text>
                      </View>
                      <MaterialIcons
                        name={
                          active
                            ? "radio-button-checked"
                            : "radio-button-unchecked"
                        }
                        size={20}
                        color={active ? "#1F6E43" : "#9CA3AF"}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={styles.primaryDarkBtn}
                activeOpacity={0.85}
                onPress={() => {
                  setSecondsLeft(899);
                  onSelectStep("invoice");
                }}
              >
                <Text style={styles.primaryBtnText}>
                  Bayar {formatRupiah(totalAmount)}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          )}

          {step === "invoice" && (
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Tagihan Simulasi</Text>
                <View style={styles.countdownPill}>
                  <Text style={styles.countdownText}>
                    {mins}:{secs}
                  </Text>
                </View>
              </View>

              <View style={styles.invoiceBox}>
                <Text style={styles.invoiceLabel}>Total Tagihan</Text>
                <Text style={styles.invoiceAmount}>
                  {formatRupiah(totalAmount)}
                </Text>
                <Text style={styles.invoiceNumber}>
                  Invoice Simulasi: #SIM-ANM-2612
                </Text>
              </View>

              {selectedMethod === "qris" ? (
                <View style={styles.qrisBox}>
                  <View style={styles.qrisFrame}>
                    <MaterialIcons
                      name="qr-code-2"
                      size={110}
                      color="#1E1916"
                    />
                  </View>
                  <Text style={styles.qrisCaption}>
                    QRIS Simulasi Kopi Anom Roastery Malang
                  </Text>
                </View>
              ) : selectedMethod === "va" ? (
                <View style={styles.vaBox}>
                  <Text style={styles.vaLabel}>
                    Nomor Virtual Account (BCA / Mandiri)
                  </Text>
                  <View style={styles.vaRow}>
                    <Text style={styles.vaNumber}>{vaNumber}</Text>
                    <TouchableOpacity
                      style={styles.vaCopyBtn}
                      onPress={async () => {
                        await Clipboard.setStringAsync(vaNumber);
                        onCopied("Nomor Virtual Account disalin");
                      }}
                    >
                      <Text style={styles.vaCopyText}>Salin</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.vaBox}>
                  <Text style={styles.vaLabel}>Pembayaran di Tempat (COD)</Text>
                  <Text style={styles.methodSub}>
                    Siapkan uang pas sebesar {formatRupiah(totalAmount)} saat
                    kurir mengantar paket ke alamatmu.
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={[
                  styles.primaryGreenBtn,
                  submitting && { opacity: 0.7 },
                ]}
                activeOpacity={0.85}
                disabled={submitting}
                onPress={() => onConfirmPayment(selectedMethod)}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    ✓ Simulasikan Pembayaran Berhasil
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}

          {step === "success" && (
            <View style={styles.successWrap}>
              <View style={styles.successCircle}>
                <MaterialIcons name="check-circle" size={44} color="#1F6E43" />
              </View>
              <Text style={styles.successTitle}>Pembayaran Berhasil!</Text>
              <Text style={styles.successSub}>
                Kopimu sedang disiapkan di Malang
                {createdInvoice ? ` (${createdInvoice})` : ""}.
              </Text>

              <TouchableOpacity
                style={[styles.primaryDarkBtn, { width: "100%" }]}
                activeOpacity={0.85}
                onPress={onGoToShipping}
              >
                <Text style={styles.primaryBtnText}>
                  Pantau di Pengiriman →
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 17, 17, 0.55)",
    justifyContent: "flex-end",
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 28,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E2DDD5",
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E1916",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E1916",
  },
  emptySub: {
    fontSize: 12.5,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 18,
  },
  voucherCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  voucherIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#DCFCE7",
    justifyContent: "center",
    alignItems: "center",
  },
  voucherTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1E1916",
  },
  voucherCode: {
    fontSize: 11.5,
    color: "#1F6E43",
    fontWeight: "600",
    marginTop: 2,
  },
  voucherUsePill: {
    backgroundColor: "#1E1916",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  voucherUseText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  addressCard: {
    backgroundColor: "#F7F6F3",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2DDD5",
    padding: 12,
    marginBottom: 16,
    gap: 4,
  },
  addressHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  addressLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#1F6E43",
  },
  addressValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E1916",
    lineHeight: 18,
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1E1916",
    marginBottom: 8,
  },
  methodCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    borderRadius: 14,
    padding: 12,
  },
  methodCardActive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#1F6E43",
  },
  methodIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  methodIconBoxActive: {
    backgroundColor: "#1F6E43",
  },
  methodTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1E1916",
  },
  methodSub: {
    fontSize: 11.5,
    color: "#6B7280",
    marginTop: 2,
    lineHeight: 16,
  },
  primaryDarkBtn: {
    backgroundColor: "#1E1916",
    borderRadius: 999,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  primaryGreenBtn: {
    backgroundColor: "#1F6E43",
    borderRadius: 999,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  countdownPill: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countdownText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#B45309",
    fontFamily: "monospace",
  },
  invoiceBox: {
    backgroundColor: "#1E1916",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    marginBottom: 16,
    gap: 4,
  },
  invoiceLabel: {
    fontSize: 11.5,
    color: "#D1D5DB",
  },
  invoiceAmount: {
    fontSize: 22,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  invoiceNumber: {
    fontSize: 11.5,
    color: "#4ADE80",
    fontFamily: "monospace",
    marginTop: 2,
  },
  qrisBox: {
    alignItems: "center",
    marginBottom: 18,
    gap: 8,
  },
  qrisFrame: {
    padding: 16,
    backgroundColor: "#F7F6F3",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2DDD5",
  },
  qrisCaption: {
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "600",
  },
  vaBox: {
    backgroundColor: "#F7F6F3",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2DDD5",
    padding: 14,
    marginBottom: 18,
    gap: 6,
  },
  vaLabel: {
    fontSize: 11.5,
    color: "#6B7280",
    fontWeight: "600",
  },
  vaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  vaNumber: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
    fontFamily: "monospace",
  },
  vaCopyBtn: {
    backgroundColor: "#1E1916",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  vaCopyText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  successWrap: {
    alignItems: "center",
    paddingVertical: 14,
    gap: 10,
  },
  successCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#DCFCE7",
    justifyContent: "center",
    alignItems: "center",
  },
  successTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#1E1916",
  },
  successSub: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 8,
  },
});
