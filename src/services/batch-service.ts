import { apiRequest } from "@/services/api-service";
import { BatchStatusType, CoffeeBatch } from "@/types/coffee";

interface WebTimelineStage {
  step?: string;
  date?: string;
  title?: string;
  desc?: string;
  stats?: string[];
  image?: string;
}

interface WebBatchRow {
  id: number | string;
  kode: string;
  title: string;
  short_title?: string | null;
  subtitle?: string | null;
  quick_pick?: boolean | null;
  is_archived?: boolean | null;
  price?: number | null;
  stock_remaining?: number | null;
  stock_total?: number | null;
  varietas?: string | null;
  lokasi?: string | null;
  asal_kebun?: string | null;
  kadar_air?: string | null;
  tanggal_roasting?: string | null;
  puncak_rasa?: string | null;
  takaran_tubruk?: string | null;
  takaran_barista?: string | null;
  tahap_5_desc?: string | null;
  flavor_notes?: string[] | null;
  roaster_note?: string | null;
  roaster_verifier?: string | null;
  scores?: Record<string, number> | null;
  status_type?: string | null;
  thumbnail?: string | null;
  thumbnail_url?: string | null;
  timeline?: WebTimelineStage[] | null;
}

export interface BatchPassportStage {
  step: string;
  date: string;
  title: string;
  description: string;
  picTag: string;
  photoUrl: string;
}

export interface BatchPassportDetail {
  code: string;
  name: string;
  origin: string;
  altitude: string;
  moisture: string;
  process: string;
  farmerGroup: string;
  roastDate: string;
  peakFlavorUntil: string;
  stockRemaining: number;
  stockTotal: number;
  price: number;
  imageUrl: string;
  brewTubruk: string;
  brewBarista: string;
  timeline: BatchPassportStage[];
  flavorNotes: string[];
  roasterNote: string;
  roasterVerifier: string;
  scores: {
    label: string;
    value: number;
  }[];
}

const resolveThumbnailUrl = (row: WebBatchRow): string => {
  if (row.thumbnail_url && row.thumbnail_url.startsWith("http")) {
    return row.thumbnail_url;
  }
  if (row.thumbnail && row.thumbnail.startsWith("http")) {
    return row.thumbnail;
  }
  if (row.thumbnail && row.thumbnail.startsWith("/")) {
    return `https://kopianom.my.id${row.thumbnail}`;
  }
  return "https://kopianom.my.id/images/arabica.jpeg";
};

const extractFarmerGroup = (row: WebBatchRow): string => {
  const stageOneStats = row.timeline?.[0]?.stats;
  if (Array.isArray(stageOneStats)) {
    const picStat = stageOneStats.find((s) =>
      s.toUpperCase().startsWith("PIC:")
    );
    if (picStat) {
      const cleaned = picStat.replace(/^PIC:\s*/i, "").trim();
      if (cleaned) return cleaned;
    }
  }
  return row.lokasi ? `Kel. Tani ${row.lokasi}` : "Mitra Tani Kopi Anom";
};

const extractProcessMethod = (row: WebBatchRow): string => {
  const stageTwoTitle = row.timeline?.[1]?.title;
  if (typeof stageTwoTitle === "string" && stageTwoTitle.trim()) {
    return stageTwoTitle.replace(/^\d+\.\s*/, "").trim();
  }
  return row.status_type === "fermenting" ? "Fermentasi" : "Full Wash";
};

const normalizeStatusType = (row: WebBatchRow): BatchStatusType => {
  if (row.is_archived || row.status_type === "archived") return "archived";
  if (row.status_type === "fermenting") return "fermenting";
  if (row.status_type === "limited") return "limited";
  return "available";
};

const mapWebBatchToCoffeeBatch = (row: WebBatchRow): CoffeeBatch => {
  const statusType = normalizeStatusType(row);
  return {
    id: String(row.id),
    batchCode: row.kode,
    coffeeName: row.title,
    shortTitle: row.short_title || row.title,
    variety: row.varietas || "-",
    origin: row.lokasi || "Malang, Jawa Timur",
    altitude: row.asal_kebun || "1.100 mdpl",
    farmer: extractFarmerGroup(row),
    processMethod: extractProcessMethod(row),
    moistureContent: row.kadar_air || "11,2% Optimal",
    roastLevel: row.puncak_rasa || "Medium Roast",
    roastDate: row.tanggal_roasting || "-",
    flavorNotes: Array.isArray(row.flavor_notes) ? row.flavor_notes : [],
    certificationNumber: row.kode,
    status: statusType === "archived" ? "REVOKED" : "AUTHENTIC",
    statusType,
    thumbnailUrl: resolveThumbnailUrl(row),
    qrImageUrl:
      row.thumbnail_url ||
      `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(row.kode)}`,
    price: typeof row.price === "number" ? row.price : 85000,
    stockRemaining:
      typeof row.stock_remaining === "number" ? row.stock_remaining : 14,
    stockTotal: typeof row.stock_total === "number" ? row.stock_total : 60,
    quickPick: Boolean(row.quick_pick),
  };
};

export const verifyBatchCode = async (
  scannedCode: string
): Promise<CoffeeBatch> => {
  const cleanCode = scannedCode.trim().toUpperCase();
  if (!cleanCode) {
    throw new Error("Kode barcode tidak valid.");
  }

  try {
    const res = await apiRequest<{ data: WebBatchRow }>(
      `/batches/${encodeURIComponent(cleanCode)}`
    );
    return mapWebBatchToCoffeeBatch(res.data);
  } catch {
    throw new Error(
      `Kode barcode "${scannedCode}" tidak terdaftar di database Kopi Anom. Waspada produk kopi tiruan!`
    );
  }
};

export const fetchAllBatches = async (): Promise<CoffeeBatch[]> => {
  const res = await apiRequest<{ data: WebBatchRow[] }>(
    "/batches?include_archived=1"
  );
  return (res.data ?? []).map(mapWebBatchToCoffeeBatch);
};

const resolveStagePhoto = (image: string | undefined, fallback: string): string => {
  const trimmed = (image ?? "").trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `https://kopianom.my.id${trimmed}`;
  }
  return fallback;
};

export const fetchBatchPassport = async (
  codeOrId: string
): Promise<BatchPassportDetail> => {
  const clean = codeOrId.trim();
  if (!clean) {
    throw new Error("Kode batch tidak valid.");
  }

  const res = await apiRequest<{ data: WebBatchRow }>(
    `/batches/${encodeURIComponent(clean)}`
  );
  const row = res.data;
  const imageUrl = resolveThumbnailUrl(row);
  const rawTimeline = Array.isArray(row.timeline) ? row.timeline : [];

  const timeline: BatchPassportStage[] = rawTimeline.map((stage, idx) => {
    const stepNum = stage.step || String(idx + 1).padStart(2, "0");
    const stats = Array.isArray(stage.stats) ? stage.stats : [];
    return {
      step: stepNum,
      date: stage.date || "-",
      title: stage.title || `Tahap ${stepNum}`,
      description:
        stage.desc ||
        "Proses kendali mutu Kopi Anom tercatat untuk batch ini.",
      picTag: stats[0] || "Terverifikasi",
      photoUrl: resolveStagePhoto(stage.image, imageUrl),
    };
  });

  if (timeline.length < 5) {
    timeline.push({
      step: "05",
      date: row.puncak_rasa || "Siap Seduh",
      title: "05. Tiba di Tangan Pelanggan",
      description:
        row.tahap_5_desc ||
        "Kopimu tiba dalam kondisi segar dan siap diseduh sesuai rekomendasi roaster.",
      picTag: "Siap Seduh",
      photoUrl: imageUrl,
    });
  }

  const rawScores = row.scores ?? {};
  const scoreKeys: [string, string][] = [
    ["Aroma", "Aroma"],
    ["Acidity", "Acidity"],
    ["Sweetness", "Sweetness"],
    ["Body", "Body"],
    ["Clean Finish", "Clean Finish"],
  ];
  const scores = scoreKeys.map(([key, label]) => {
    const val = Number(rawScores[key] ?? rawScores[key.toLowerCase()] ?? 4.2);
    return {
      label,
      value: Math.min(5, Math.max(0, Number.isFinite(val) ? val : 4.2)),
    };
  });

  return {
    code: row.kode,
    name: row.title,
    origin: row.lokasi || "Malang, Jawa Timur",
    altitude: row.asal_kebun || "1.100–1.250 mdpl",
    moisture: row.kadar_air || "11,5% Optimal",
    process: extractProcessMethod(row),
    farmerGroup: extractFarmerGroup(row),
    roastDate: row.tanggal_roasting || "-",
    peakFlavorUntil: row.puncak_rasa || "-",
    stockRemaining:
      typeof row.stock_remaining === "number" ? row.stock_remaining : 14,
    stockTotal: typeof row.stock_total === "number" ? row.stock_total : 60,
    price: typeof row.price === "number" ? row.price : 85000,
    imageUrl,
    brewTubruk: row.takaran_tubruk || "1,5 Sdm + 200ml Air 92°C",
    brewBarista: row.takaran_barista || "Rasio 1:15 (15g : 225ml)",
    timeline,
    flavorNotes:
      Array.isArray(row.flavor_notes) && row.flavor_notes.length > 0
        ? row.flavor_notes
        : ["Brown Sugar", "Sweet Citrus", "Clean Finish"],
    roasterNote:
      row.roaster_note ||
      "Disangrai dalam micro-batch untuk menjaga karakter manis alami dan kebersihan rasa.",
    roasterVerifier: row.roaster_verifier || "Head Roaster Kopi Anom",
    scores,
  };
};

export const verifyBatchWithThen = (
  scannedCode: string,
  onSuccess: (batch: CoffeeBatch) => void,
  onError: (errorMessage: string) => void
): void => {
  verifyBatchCode(scannedCode)
    .then((batch) => {
      onSuccess(batch);
    })
    .catch((error: Error) => {
      onError(error.message || "Gagal memverifikasi batch");
    });
};
