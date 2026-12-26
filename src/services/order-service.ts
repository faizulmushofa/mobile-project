import { ApiError, apiRequest } from "@/services/api-service";
import { Order } from "@/types/order";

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
