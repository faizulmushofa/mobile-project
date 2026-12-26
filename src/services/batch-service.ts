import { apiRequest } from "@/services/api-service";
import { BatchStatusType, CoffeeBatch } from "@/types/coffee";

interface WebTimelineStage {
  step?: string;
  title?: string;
  stats?: string[];
}

interface WebBatchRow {
  id: number | string;
  kode: string;
  title: string;
  short_title?: string | null;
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
  flavor_notes?: string[] | null;
  roaster_verifier?: string | null;
  status_type?: string | null;
  thumbnail?: string | null;
  thumbnail_url?: string | null;
  timeline?: WebTimelineStage[] | null;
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
