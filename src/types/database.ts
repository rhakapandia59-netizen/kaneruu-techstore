export type UserRole = 'client' | 'manager' | 'admin';
export type AccountStatus = 'pending' | 'approved' | 'rejected';

export type ProductCategory =
  | 'Networking'
  | 'Peripherals'
  | 'Storage'
  | 'Accessories'
  | 'Monitors';

export type OrderStatus =
  | 'Pending'
  | 'Paid'
  | 'Processing'
  | 'Completed'
  | 'Cancelled';

export type PaymentMethod =
  | 'Transfer Bank BCA'
  | 'Transfer Bank Mandiri'
  | 'QRIS'
  | 'COD';

export type TicketStatus = 'Open' | 'Answered';

export interface Profile {
  id: string;
  full_name: string | null;
  email?: string | null;
  phone: string | null;
  role: UserRole;
  status: AccountStatus;
  created_at?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory | string;
  price: number;
  stock: number;
  image_url: string | null;
  description: string | null;
  created_at?: string;
}

export interface OrderItem {
  id?: string;
  order_id?: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface Order {
  id: string;
  invoice_number: string;
  user_id: string;
  customer_name: string;
  customer_whatsapp: string;
  shipping_address: string;
  payment_method: string;
  subtotal: number;
  tax: number;
  total_amount: number;
  status: OrderStatus;
  created_at: string;
  order_items?: OrderItem[];
}

export interface SupportTicket {
  id: string;
  user_id: string;
  customer_name: string;
  subject: string;
  message: string;
  admin_reply: string | null;
  status: TicketStatus;
  created_at: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}
