import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, { useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export type GrindOption = "Biji Utuh" | "Halus - Tubruk" | "Kasar - Barista";

const GRIND_OPTIONS: GrindOption[] = [
  "Biji Utuh",
  "Halus - Tubruk",
  "Kasar - Barista",
];

const ARABICA_STEPS = [90, 80, 70, 60, 50, 40, 30, 20, 10];

export interface QuickOrderProduct {
  title: string;
  batchCode: string;
  price: number;
  stockRemaining: number;
  imageUrl: string;
}

export interface CustomMixPreset {
  arabicaPct: number;
  robustaPct: number;
  grind: GrindOption;
}

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

interface QuickOrderBottomSheetProps {
  visible: boolean;
  product: QuickOrderProduct | null;
  onClose: () => void;
  onConfirm: (payload: {
    product: QuickOrderProduct;
    grind: GrindOption;
    qty: number;
    subtotal: number;
  }) => void;
}

export function QuickOrderBottomSheet({
  visible,
  product,
  onClose,
  onConfirm,
}: QuickOrderBottomSheetProps) {
  const [grind, setGrind] = useState<GrindOption>("Halus - Tubruk");
  const [qty, setQty] = useState<number>(1);
  const [lastBatchKey, setLastBatchKey] = useState<string>("");

  const currentKey = product ? `${product.batchCode}:${product.title}` : "";
  if (currentKey && currentKey !== lastBatchKey) {
    setLastBatchKey(currentKey);
    setGrind("Halus - Tubruk");
    setQty(1);
  }

  if (!product) {
    return null;
  }

  const maxStock = Math.max(1, product.stockRemaining);
  const subtotal = product.price * qty;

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

          <View style={styles.productRow}>
            <Image
              source={{ uri: product.imageUrl }}
              style={styles.productThumb}
              contentFit="cover"
            />
            <View style={styles.productInfo}>
              <Text style={styles.productTitle} numberOfLines={1}>
                {product.title}
              </Text>
              <View style={styles.productMetaRow}>
                <View style={styles.batchCodeBadge}>
                  <Text style={styles.batchCodeText}>{product.batchCode}</Text>
                </View>
                <Text style={styles.stockText}>
                  Sisa {product.stockRemaining} Pouch
                </Text>
              </View>
              <Text style={styles.unitPrice}>
                {formatRupiah(product.price)} / 200g
              </Text>
            </View>
          </View>

          <Text style={styles.sectionLabel}>Pilih Jenis Gilingan</Text>
          <View style={styles.grindRow}>
            {GRIND_OPTIONS.map((option) => {
              const active = grind === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.grindChip, active && styles.grindChipActive]}
                  activeOpacity={0.8}
                  onPress={() => setGrind(option)}
                >
                  <Text
                    style={[
                      styles.grindChipText,
                      active && styles.grindChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.qtyRow}>
            <Text style={styles.qtyLabel}>Jumlah (200g / Pouch)</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={[styles.stepBtn, qty <= 1 && styles.stepBtnDisabled]}
                activeOpacity={0.8}
                disabled={qty <= 1}
                onPress={() => setQty((q) => Math.max(1, q - 1))}
              >
                <Text style={styles.stepBtnText}>−</Text>
              </TouchableOpacity>
              <Text style={styles.stepQtyText}>{qty}</Text>
              <TouchableOpacity
                style={[
                  styles.stepBtn,
                  qty >= maxStock && styles.stepBtnDisabled,
                ]}
                activeOpacity={0.8}
                disabled={qty >= maxStock}
                onPress={() => setQty((q) => Math.min(maxStock, q + 1))}
              >
                <Text style={styles.stepBtnText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.footerRow}>
            <View>
              <Text style={styles.subtotalLabel}>Subtotal</Text>
              <Text style={styles.subtotalValue}>{formatRupiah(subtotal)}</Text>
            </View>
            <TouchableOpacity
              style={styles.primaryCtaBtn}
              activeOpacity={0.85}
              onPress={() =>
                onConfirm({
                  product,
                  grind,
                  qty,
                  subtotal,
                })
              }
            >
              <Text style={styles.primaryCtaText}>
                + Masukkan ke Keranjang
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface CustomMixBottomSheetProps {
  visible: boolean;
  initialPreset: CustomMixPreset;
  onClose: () => void;
  onConfirm: (payload: {
    arabicaPct: number;
    robustaPct: number;
    grind: GrindOption;
    qty: number;
    totalPrice: number;
    saveAsFavorite: boolean;
  }) => void;
}

export function CustomMixBottomSheet({
  visible,
  initialPreset,
  onClose,
  onConfirm,
}: CustomMixBottomSheetProps) {
  const [arabicaPct, setArabicaPct] = useState<number>(
    initialPreset.arabicaPct
  );
  const [grind, setGrind] = useState<GrindOption>(initialPreset.grind);
  const [qty, setQty] = useState<number>(1);
  const [saveAsFavorite, setSaveAsFavorite] = useState<boolean>(true);
  const [trackWidth, setTrackWidth] = useState<number>(280);

  const robustaPct = 100 - arabicaPct;

  const updateFromLocationX = (x: number) => {
    const width = Math.max(1, trackWidth);
    const ratio = Math.min(1, Math.max(0, x / width));
    const idx = Math.round(ratio * (ARABICA_STEPS.length - 1));
    setArabicaPct(ARABICA_STEPS[idx] ?? 70);
  };

  const tastePrediction =
    arabicaPct >= 70
      ? "Wangi & Segar — Pas untuk Kopi Hitam / V60 / Americano"
      : arabicaPct >= 40
        ? "Seimbang & Manis — Nyaman untuk Tubruk Harian & Kopi Susu"
        : "Pekat & Creamy — Nendang untuk Es Kopi Susu Gula Aren";

  const unitPrice = Math.round(
    (arabicaPct / 100) * 85000 + (robustaPct / 100) * 65000
  );
  const totalPrice = unitPrice * qty;
  const activeStepIdx = ARABICA_STEPS.indexOf(arabicaPct);
  const thumbLeftPct =
    activeStepIdx >= 0 ? (activeStepIdx / (ARABICA_STEPS.length - 1)) * 100 : 25;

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
        <View style={[styles.sheet, styles.tallSheet]}>
          <View style={styles.handle} />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.mixScrollContent}
          >
            <View style={styles.mixHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.mixTitle}>Racik Custom Mix</Text>
                <Text style={styles.mixSubtitle}>
                  Atur keseimbangan Arabica &amp; Robusta Malang (200g)
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeIconBtn}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <MaterialIcons name="close" size={18} color="#1E1916" />
              </TouchableOpacity>
            </View>

            {/* Visual Rasio Live */}
            <View style={styles.ratioDarkCard}>
              <View style={styles.ratioNumbersRow}>
                <View>
                  <Text style={styles.ratioNumberArabica}>
                    {arabicaPct}% Arabica
                  </Text>
                  <Text style={styles.ratioSubLabel}>Malang Highland</Text>
                </View>
                <View style={styles.ratioDividerPipe} />
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.ratioNumberRobusta}>
                    {robustaPct}% Robusta
                  </Text>
                  <Text style={styles.ratioSubLabel}>Fine Body</Text>
                </View>
              </View>

              <View style={styles.ratioBarTrack}>
                <View
                  style={[styles.ratioBarArabica, { flex: arabicaPct }]}
                />
                <View
                  style={[styles.ratioBarRobusta, { flex: robustaPct }]}
                />
              </View>

              <Text style={styles.tastePrediction}>{tastePrediction}</Text>
            </View>

            {/* Kontrol Slider Persentase 10% */}
            <Text style={styles.sectionLabel}>
              Geser Komposisi (Kelipatan 10%)
            </Text>
            <View style={styles.sliderBox}>
              <View
                style={styles.sliderTrackHit}
                onLayout={(e) => {
                  setTrackWidth(e.nativeEvent.layout.width);
                }}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={(evt) => {
                  updateFromLocationX(evt.nativeEvent.locationX);
                }}
                onResponderMove={(evt) => {
                  updateFromLocationX(evt.nativeEvent.locationX);
                }}
              >
                <View style={styles.sliderTrackBg}>
                  <View
                    style={[
                      styles.sliderTrackFill,
                      { width: `${thumbLeftPct}%` },
                    ]}
                  />
                </View>
                <View
                  style={[
                    styles.sliderThumb,
                    { left: `${thumbLeftPct}%` },
                  ]}
                />
              </View>

              <View style={styles.sliderTicksRow}>
                {ARABICA_STEPS.map((step) => (
                  <TouchableOpacity
                    key={step}
                    onPress={() => setArabicaPct(step)}
                    hitSlop={6}
                  >
                    <Text
                      style={[
                        styles.sliderTickText,
                        arabicaPct === step && styles.sliderTickTextActive,
                      ]}
                    >
                      {step}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 3 Tombol Preset Cepat */}
            <View style={styles.presetRow}>
              {[
                { label: "80:20 Segar", arabica: 80 },
                { label: "50:50 Seimbang", arabica: 50 },
                { label: "30:70 Kopi Susu", arabica: 30 },
              ].map((preset) => {
                const active = arabicaPct === preset.arabica;
                return (
                  <TouchableOpacity
                    key={preset.label}
                    style={[
                      styles.presetPill,
                      active && styles.presetPillActive,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setArabicaPct(preset.arabica)}
                  >
                    <Text
                      style={[
                        styles.presetPillText,
                        active && styles.presetPillTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Pilihan Gilingan */}
            <Text style={styles.sectionLabel}>Pilih Jenis Gilingan</Text>
            <View style={styles.grindRow}>
              {GRIND_OPTIONS.map((option) => {
                const active = grind === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.grindChip, active && styles.grindChipActive]}
                    activeOpacity={0.8}
                    onPress={() => setGrind(option)}
                  >
                    <Text
                      style={[
                        styles.grindChipText,
                        active && styles.grindChipTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Pengatur Jumlah */}
            <View style={styles.qtyRow}>
              <Text style={styles.qtyLabel}>Jumlah (200g / Pouch)</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={[styles.stepBtn, qty <= 1 && styles.stepBtnDisabled]}
                  activeOpacity={0.8}
                  disabled={qty <= 1}
                  onPress={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Text style={styles.stepBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.stepQtyText}>{qty}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  activeOpacity={0.8}
                  onPress={() => setQty((q) => q + 1)}
                >
                  <Text style={styles.stepBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Toggle Simpan sebagai Racikan Favorit */}
            <View style={styles.favoriteToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.favoriteToggleTitle}>
                  Simpan sebagai Racikan Favoritku
                </Text>
                <Text style={styles.favoriteToggleSub}>
                  Tersimpan di Tab Profil untuk pesan ulang 1 klik
                </Text>
              </View>
              <Switch
                value={saveAsFavorite}
                onValueChange={setSaveAsFavorite}
                trackColor={{ false: "#E2DDD5", true: "#1F6E43" }}
                thumbColor="#FFFFFF"
              />
            </View>
          </ScrollView>

          <View style={styles.footerRow}>
            <View>
              <Text style={styles.subtotalLabel}>
                {formatRupiah(unitPrice)} / 200g
              </Text>
              <Text style={styles.subtotalValue}>
                {formatRupiah(totalPrice)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.primaryCtaBtn}
              activeOpacity={0.85}
              onPress={() =>
                onConfirm({
                  arabicaPct,
                  robustaPct,
                  grind,
                  qty,
                  totalPrice,
                  saveAsFavorite,
                })
              }
            >
              <Text style={styles.primaryCtaText}>
                + Masukkan Racikan ke Keranjang
              </Text>
            </TouchableOpacity>
          </View>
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
  tallSheet: {
    maxHeight: "90%",
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E2DDD5",
    alignSelf: "center",
    marginBottom: 16,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 18,
  },
  productThumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: "#F7F6F3",
  },
  productInfo: {
    flex: 1,
    gap: 4,
  },
  productTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
  },
  productMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  batchCodeBadge: {
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  batchCodeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#1E1916",
    fontFamily: "monospace",
  },
  stockText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#1F6E43",
  },
  unitPrice: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1E1916",
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1E1916",
    marginBottom: 8,
  },
  grindRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 18,
  },
  grindChip: {
    flex: 1,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  grindChipActive: {
    backgroundColor: "#1E1916",
    borderColor: "#1E1916",
  },
  grindChipText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#1E1916",
  },
  grindChipTextActive: {
    color: "#FFFFFF",
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  qtyLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1E1916",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    justifyContent: "center",
    alignItems: "center",
  },
  stepBtnDisabled: {
    opacity: 0.4,
  },
  stepBtnText: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E1916",
  },
  stepQtyText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E1916",
    minWidth: 22,
    textAlign: "center",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#E2DDD5",
  },
  subtotalLabel: {
    fontSize: 11,
    color: "#6B7280",
  },
  subtotalValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E1916",
  },
  primaryCtaBtn: {
    flex: 1,
    backgroundColor: "#1E1916",
    borderRadius: 999,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  primaryCtaText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  mixScrollContent: {
    paddingBottom: 10,
  },
  mixHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 10,
  },
  mixTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#1E1916",
  },
  mixSubtitle: {
    fontSize: 12.5,
    color: "#6B7280",
    marginTop: 2,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    justifyContent: "center",
    alignItems: "center",
  },
  ratioDarkCard: {
    backgroundColor: "#1E1916",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  ratioNumbersRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  ratioDividerPipe: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  ratioNumberArabica: {
    fontSize: 17,
    fontWeight: "800",
    color: "#4ADE80",
  },
  ratioNumberRobusta: {
    fontSize: 17,
    fontWeight: "800",
    color: "#FBBF24",
  },
  ratioSubLabel: {
    fontSize: 10.5,
    color: "#9CA3AF",
    marginTop: 2,
  },
  ratioBarTrack: {
    height: 10,
    borderRadius: 999,
    overflow: "hidden",
    flexDirection: "row",
    backgroundColor: "#332C28",
    marginBottom: 10,
  },
  ratioBarArabica: {
    backgroundColor: "#1F6E43",
    height: "100%",
  },
  ratioBarRobusta: {
    backgroundColor: "#D97706",
    height: "100%",
  },
  tastePrediction: {
    fontSize: 12,
    fontWeight: "600",
    color: "#F3F4F6",
    lineHeight: 17,
  },
  sliderBox: {
    marginBottom: 12,
  },
  sliderTrackHit: {
    height: 36,
    justifyContent: "center",
    position: "relative",
  },
  sliderTrackBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#E2DDD5",
    overflow: "hidden",
  },
  sliderTrackFill: {
    height: "100%",
    backgroundColor: "#1F6E43",
  },
  sliderThumb: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#1E1916",
    borderWidth: 3,
    borderColor: "#FFFFFF",
    marginLeft: -12,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  sliderTicksRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  sliderTickText: {
    fontSize: 10.5,
    color: "#6B7280",
    fontWeight: "600",
  },
  sliderTickTextActive: {
    color: "#1E1916",
    fontWeight: "800",
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 18,
  },
  presetPill: {
    flex: 1,
    backgroundColor: "#F7F6F3",
    borderWidth: 1,
    borderColor: "#E2DDD5",
    borderRadius: 999,
    paddingVertical: 8,
    alignItems: "center",
  },
  presetPillActive: {
    backgroundColor: "#DCFCE7",
    borderColor: "#1F6E43",
  },
  presetPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1E1916",
  },
  presetPillTextActive: {
    color: "#1F6E43",
  },
  favoriteToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F7F6F3",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2DDD5",
    padding: 12,
    gap: 10,
    marginBottom: 8,
  },
  favoriteToggleTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E1916",
  },
  favoriteToggleSub: {
    fontSize: 11,
    color: "#6B7280",
    marginTop: 2,
  },
});
