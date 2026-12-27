import { ApiError, apiRequest } from "@/services/api-service";
import { Order } from "@/types/order";

export interface CreateOrderItemPayload {
  name: string;
  grind?: string | null;
  weight?: string | null;
  price: number;
  qty: number;
  batch_code?: string | null;
}

export interface CreateOrderPayload {
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  customer_postal_code: string;
  shipping_cost?: number;
  voucher_code?: string | null;
  discount_amount?: number;
  payment_method?: string | null;
  courier?: string | null;
  estimated_arrival?: string | null;
  source?: "beranda" | "batch" | "web" | "mobile";
  items: CreateOrderItemPayload[];
}

export const fetchMyOrders = async (): Promise<Order[]> => {
  try {
    const res = await apiRequest<{ data: Order[] }>("/orders");
    return res.data ?? [];
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      try {
        const fallback = await apiRequest<{ data: Order[] }>("/my-orders");
        return fallback.data ?? [];
      } catch (fallbackErr) {
        if (
          fallbackErr instanceof ApiError &&
          (fallbackErr.status === 403 || fallbackErr.status === 404)
        ) {
          return [];
        }
        throw fallbackErr;
      }
    }
    throw err;
  }
};

export const createOrder = async (
  payload: CreateOrderPayload
): Promise<Order> => {
  const res = await apiRequest<{ data: Order }>("/orders", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      source: payload.source ?? "mobile",
    }),
  });
  return res.data;
};
