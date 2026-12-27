import { apiRequest } from "@/services/api-service";

export interface StampSlotItem {
  batch_code: string;
  scanned_at: string;
}

export interface ProductCodeStampItem {
  id: number;
  unique_code: string;
  batch_id: number;
  batch_kode: string | null;
  batch_name: string | null;
  short_title: string | null;
  thumbnail_url: string | null;
  scan_count: number;
  claimed_at: string | null;
}

export interface MyStampsResponse {
  stamps_count: number;
  max_stamps: number;
  product_codes: ProductCodeStampItem[];
}

export type QrVerifyStatus =
  | "verified_first_time"
  | "already_owned"
  | "verified_guest"
  | "duplicate_warning"
  | "invalid";

export interface QrVerifyBatchInfo {
  kode: string;
  title: string;
  short_title: string;
  lokasi: string;
  varietas?: string;
  asal_kebun?: string;
  tanggal_roasting: string;
  thumbnail?: string;
  roaster_verifier?: string;
  flavor_notes?: string[];
}

export interface QrVerifyResponse {
  status: QrVerifyStatus;
  message?: string;
  warning?: string;
  unique_code?: string;
  scan_count?: number;
  claimed_at?: string | null;
  stamps_count?: number | null;
  max_stamps?: number;
  batch?: QrVerifyBatchInfo | null;
}

export async function fetchMyStamps(): Promise<MyStampsResponse> {
  return apiRequest<MyStampsResponse>("/my-stamps");
}

export async function verifyQrCode(code: string): Promise<QrVerifyResponse> {
  return apiRequest<QrVerifyResponse>("/qr/verify", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function claimStampReward(): Promise<MyStampsResponse & { message?: string }> {
  return apiRequest<MyStampsResponse & { message?: string }>("/stamps/claim", {
    method: "POST",
  });
}
