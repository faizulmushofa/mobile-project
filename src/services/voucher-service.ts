import { apiRequest } from "@/services/api-service";

export interface VoucherItem {
  id?: number;
  code: string;
  title: string;
  discount_amount: number;
  min_subtotal: number;
  expires_at?: string | null;
}

export async function fetchMyVouchers(): Promise<VoucherItem[]> {
  const res = await apiRequest<{ data: VoucherItem[] }>("/my-vouchers");
  return res.data ?? [];
}

export async function validateVoucherCode(
  code: string,
  subtotal: number
): Promise<VoucherItem> {
  const res = await apiRequest<{
    valid: boolean;
    message?: string;
    voucher: VoucherItem;
  }>("/vouchers/validate", {
    method: "POST",
    body: JSON.stringify({ code, subtotal }),
  });
  return res.voucher;
}

export async function claimStampVoucher(): Promise<{
  message: string;
  stamps_count: number;
  voucher: VoucherItem;
}> {
  return apiRequest<{
    message: string;
    stamps_count: number;
    voucher: VoucherItem;
  }>("/stamps/claim-voucher", {
    method: "POST",
  });
}
