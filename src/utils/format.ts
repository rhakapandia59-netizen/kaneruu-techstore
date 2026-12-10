import { Order, ProductCategory } from '../types/database';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_techstore_hardware_1796902935960.jpg';

export const CATEGORY_IMAGES: Record<string, string> = {
  Networking: '/src/assets/images/cat_networking_1796902939101.jpg',
  Peripherals: '/src/assets/images/cat_peripherals_1796902937599.jpg',
  Storage: '/src/assets/images/cat_storage_1796902937884.jpg',
  Accessories: '/src/assets/images/cat_accessories_1796902937451.jpg',
  Monitors: '/src/assets/images/cat_monitors_1796902938489.jpg',
};

export const PRODUCT_CATEGORIES: ('All' | ProductCategory)[] = [
  'All',
  'Networking',
  'Peripherals',
  'Storage',
  'Accessories',
  'Monitors',
];

export const DEFAULT_STORE_WHATSAPP = '089525986114';
export const CS_WHATSAPP_NUMBER = '6289525986114';

export function getFallbackProductImage(category?: string | null): string {
  if (category && CATEGORY_IMAGES[category]) {
    return CATEGORY_IMAGES[category];
  }
  return CATEGORY_IMAGES.Networking;
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDateID(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function generateInvoiceNumber(): string {
  const now = new Date();
  const yyyy = now.getFullYear().toString();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const randomDigits = Math.floor(1000 + Math.random() * 9000).toString();
  return `INV/${yyyy}${mm}${dd}/${randomDigits}`;
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsAppInvoiceUrl(order: Order, targetPhone?: string): string {
  const phone = normalizeWhatsAppNumber(targetPhone || order.customer_whatsapp || '');
  const itemsText = (order.order_items || [])
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.product_name} (${item.quantity}x @ ${formatIDR(item.unit_price)}) = ${formatIDR(item.total_price)}`
    )
    .join('\n');

  const lines = [
    '*KANERUU TECHSTORE — INVOICE RESMI*',
    'Solusi Perangkat IT & Jaringan',
    '--------------------------------',
    `No. Invoice : ${order.invoice_number}`,
    `Tanggal     : ${formatDateID(order.created_at)}`,
    `Pelanggan   : ${order.customer_name}`,
    `Alamat      : ${order.shipping_address}`,
    `Pembayaran  : ${order.payment_method}`,
    `Status      : *LUNAS / PEMBAYARAN SUKSES (${order.status})*`,
    '--------------------------------',
    '*Rincian Perangkat:*',
    itemsText || '- (Lihat detail pesanan pada sistem)',
    '--------------------------------',
    `Subtotal    : ${formatIDR(order.subtotal)}`,
    `PPN (11%)   : ${formatIDR(order.tax)}`,
    `*Grand Total: ${formatIDR(order.total_amount)}*`,
    '',
    'Terima kasih telah berbelanja di KANERUU TECHSTORE.',
  ];

  const encoded = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
