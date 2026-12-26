export type OrderStatus =
  | "pending"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface OrderItem {
  name: string;
  grind?: string;
  weight?: string;
  price: number;
  qty: number;
  batch_code?: string;
  image_url?: string;
}

export interface Order {
  id: number | string;
  invoice_number: string;
  user_id: number | string | null;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  shipping_address?: string;
  customer_postal_code?: string;
  items: OrderItem[];
  courier: string | null;
  tracking_number: string | null;
  estimated_arrival: string | null;
  last_checkpoint?: string | null;
  subtotal: number;
  shipping_cost: number;
  grand_total: number;
  status: OrderStatus;
  source?: "beranda" | "batch" | "web" | "mobile";
  created_at: string;
}
