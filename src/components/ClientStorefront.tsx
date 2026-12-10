import React, { useState, useMemo } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Package,
  FileText,
  Headphones,
  LogOut,
  LogIn,
  X,
  Send,
  AlertTriangle,
  Copy,
  Check,
  ArrowRight,
  Cpu,
  CreditCard,
  Ban,
  MessageCircle,
} from 'lucide-react';
import {
  CartItem,
  Order,
  PaymentMethod,
  Product,
  Profile,
  SupportTicket,
} from '../types/database';
import {
  CS_WHATSAPP_NUMBER,
  HERO_BANNER_IMAGE,
  PRODUCT_CATEGORIES,
  formatDateID,
  formatIDR,
  generateInvoiceNumber,
  getFallbackProductImage,
  normalizeWhatsAppNumber,
} from '../utils/format';
import { SUPABASE_SQL_SETUP, supabase } from '../lib/supabase';
import { OrderStatusLabel, TicketStatusLabel } from './StatusText';

interface ClientStorefrontProps {
  profile: Profile | null;
  userEmail: string | null;
  products: Product[];
  productsLoading: boolean;
  productsError: string | null;
  orders: Order[];
  ordersLoading: boolean;
  tickets: SupportTicket[];
  ticketsLoading: boolean;
  cart: CartItem[];
  onAddToCart: (product: Product, qty?: number) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  onRefreshData: () => Promise<void>;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onLogout: () => Promise<void>;
  onViewInvoice: (order: Order) => void;
  onPayOrder: (order: Order) => void;
  storeWhatsapp: string;
  notify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

type ClientTab = 'catalog' | 'orders' | 'support';

export const ClientStorefront: React.FC<ClientStorefrontProps> = ({
  profile,
  userEmail,
  products,
  productsLoading,
  productsError,
  orders,
  ordersLoading,
  tickets,
  ticketsLoading,
  cart,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  onRefreshData,
  onOpenAuth,
  onLogout,
  onViewInvoice,
  onPayOrder,
  storeWhatsapp,
  notify,
}) => {
  const [activeTab, setActiveTab] = useState<ClientTab>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [shippingAddress, setShippingAddress] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState(profile?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Transfer Bank BCA');
  const [checkingOut, setCheckingOut] = useState(false);

  const [cancelModalOrder, setCancelModalOrder] = useState<Order | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [cancelRefundStep, setCancelRefundStep] = useState(false);

  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const cartTax = useMemo(() => Math.round(cartSubtotal * 0.11), [cartSubtotal]);
  const cartGrandTotal = cartSubtotal + cartTax;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat =
        selectedCategory === 'All' ||
        p.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, searchQuery, selectedCategory]);

  const handleOpenProductDetail = (product: Product) => {
    setSelectedProduct(product);
    setDetailQty(1);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SETUP);
      setCopiedSql(true);
      notify('success', 'SQL Disalin', 'Tempelkan ke Supabase SQL Editor untuk mengaktifkan izin akses.');
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      notify('error', 'Gagal Menyalin', 'Silakan salin manual dari kotak teks.');
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!profile) {
      setIsCartOpen(false);
      onOpenAuth('login');
      notify('info', 'Login Diperlukan', 'Silakan masuk sebagai Client untuk menyelesaikan pesanan.');
      return;
    }

    if (profile.role !== 'client') {
      notify('warning', 'Akses Dibatasi', 'Checkout hanya dapat dilakukan menggunakan akun Client.');
      return;
    }

    if (cart.length === 0) {
      notify('warning', 'Keranjang Kosong', 'Tambahkan perangkat IT terlebih dahulu.');
      return;
    }

    const addressTrimmed = shippingAddress.trim();
    const waTrimmed = (customerWhatsapp || profile.phone || '').trim();

    if (!addressTrimmed || !waTrimmed) {
      notify('error', 'Data Belum Lengkap', 'Alamat pengiriman dan nomor WhatsApp wajib diisi.');
      return;
    }

    setCheckingOut(true);
    try {
      // 1. Validate live stock in Supabase before creating order
      const productIds = cart.map((c) => c.product.id);
      const { data: latestProducts, error: stockCheckErr } = await supabase
        .from('products')
        .select('id, name, stock, price')
        .in('id', productIds);

      if (stockCheckErr) throw stockCheckErr;

      const stockMap = new Map((latestProducts || []).map((p) => [p.id, p]));
      for (const item of cart) {
        const live = stockMap.get(item.product.id);
        if (!live) {
          throw new Error(`Produk ${item.product.name} tidak lagi tersedia.`);
        }
        if (item.quantity > live.stock) {
          throw new Error(
            `Stok ${item.product.name} tidak mencukupi (tersedia ${live.stock} unit).`
          );
        }
      }

      // 2. Generate invoice & insert order header
      const invoiceNumber = generateInvoiceNumber();
      const { data: createdOrder, error: orderErr } = await supabase
        .from('orders')
        .insert({
          invoice_number: invoiceNumber,
          user_id: profile.id,
          customer_name: profile.full_name || userEmail || 'Client KANERUU TECHSTORE',
          customer_whatsapp: waTrimmed,
          shipping_address: addressTrimmed,
          payment_method: paymentMethod,
          subtotal: cartSubtotal,
          tax: cartTax,
          total_amount: cartGrandTotal,
          status: 'Pending',
        })
        .select()
        .single();

      if (orderErr || !createdOrder) {
        throw orderErr || new Error('Gagal menyimpan pesanan.');
      }

      // 3. Insert order_items
      const itemsPayload = cart.map((item) => ({
        order_id: createdOrder.id,
        product_id: item.product.id,
        product_name: item.product.name,
        quantity: item.quantity,
        unit_price: item.product.price,
        total_price: item.product.price * item.quantity,
      }));

      const { data: insertedItems, error: itemsErr } = await supabase
        .from('order_items')
        .insert(itemsPayload)
        .select();

      if (itemsErr) throw itemsErr;

      // 4. Deduct product stock
      for (const item of cart) {
        const live = stockMap.get(item.product.id);
        const newStock = Math.max(0, (live?.stock ?? item.product.stock) - item.quantity);
        const { error: updateErr } = await supabase
          .from('products')
          .update({ stock: newStock })
          .eq('id', item.product.id);

        if (updateErr) throw updateErr;
      }

      const fullOrder: Order = {
        ...(createdOrder as Order),
        order_items: insertedItems || itemsPayload,
      };

      onClearCart();
      setShippingAddress('');
      setIsCartOpen(false);
      await onRefreshData();

      notify(
        'info',
        'Pesanan Dibuat (Menunggu Pembayaran)',
        `Pesanan ${invoiceNumber} telah disimpan. Silakan selesaikan pembayaran.`
      );
      setActiveTab('orders');
      onPayOrder(fullOrder);
    } catch (err) {
      notify(
        'error',
        'Gagal Membuat Pesanan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat checkout.'
      );
    } finally {
      setCheckingOut(false);
    }
  };

  const handleOpenCancelModal = (order: Order) => {
    setCancelModalOrder(order);
    setCancelRefundStep(false);
  };

  const handleConfirmCancelOrder = async (order: Order, showRefundOptionsAfter: boolean) => {
    setCancellingOrder(true);
    try {
      // 1. Fetch order items if not already attached
      let itemsToRestore = order.order_items || [];
      if (itemsToRestore.length === 0) {
        const { data: fetchedItems } = await supabase
          .from('order_items')
          .select('product_id, quantity')
          .eq('order_id', order.id);
        itemsToRestore = (fetchedItems as typeof itemsToRestore) || [];
      }

      // 2. Restore stock for each product
      if (itemsToRestore.length > 0) {
        const productIds = itemsToRestore.map((i) => i.product_id);
        const { data: currentProducts } = await supabase
          .from('products')
          .select('id, stock')
          .in('id', productIds);

        const stockMap = new Map((currentProducts || []).map((p) => [p.id, p.stock]));
        for (const item of itemsToRestore) {
          const currentStock = stockMap.get(item.product_id);
          if (currentStock !== undefined) {
            await supabase
              .from('products')
              .update({ stock: currentStock + item.quantity })
              .eq('id', item.product_id);
          }
        }
      }

      // 3. Update order status to Cancelled
      const { error: cancelErr } = await supabase
        .from('orders')
        .update({ status: 'Cancelled' })
        .eq('id', order.id);

      if (cancelErr) throw cancelErr;

      await onRefreshData();

      if (showRefundOptionsAfter) {
        setCancelModalOrder({ ...order, status: 'Cancelled' });
        setCancelRefundStep(true);
        notify(
          'info',
          'Pesanan Dibatalkan',
          'Stok dikembalikan. Silakan ajukan pengembalian dana melalui Customer Service.'
        );
      } else {
        setCancelModalOrder(null);
        notify(
          'success',
          'Pesanan Dibatalkan',
          `Pesanan ${order.invoice_number} dibatalkan dan stok perangkat telah dikembalikan.`
        );
      }
    } catch (err) {
      notify(
        'error',
        'Gagal Membatalkan Pesanan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membatalkan pesanan.'
      );
    } finally {
      setCancellingOrder(false);
    }
  };

  const handleOpenRefundTicket = (order: Order) => {
    setTicketSubject(`Pengajuan Refund - ${order.invoice_number}`);
    setTicketMessage(
      `Halo Tim Customer Service KANERUU TECHSTORE,\n\nSaya mengajukan pengembalian dana (refund) untuk pesanan yang telah dibatalkan:\n- No. Invoice: ${order.invoice_number}\n- Total Pembayaran: ${formatIDR(order.total_amount)}\n- Metode Pembayaran: ${order.payment_method}\n\nMohon informasi proses pengembalian dana ke rekening/e-wallet saya.`
    );
    setCancelModalOrder(null);
    setCancelRefundStep(false);
    setActiveTab('support');
    notify(
      'info',
      'Formulir Tiket Refund Siap',
      'Silakan periksa detail pengajuan refund dan klik Kirim Tiket Bantuan.'
    );
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onOpenAuth('login');
      notify('info', 'Login Diperlukan', 'Silakan masuk terlebih dahulu untuk membuat tiket CS.');
      return;
    }

    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      notify('error', 'Form Belum Lengkap', 'Subjek dan pesan keluhan wajib diisi.');
      return;
    }

    setSubmittingTicket(true);
    try {
      const { error } = await supabase.from('support_tickets').insert({
        user_id: profile.id,
        customer_name: profile.full_name || userEmail || 'Client',
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
        status: 'Open',
      });

      if (error) throw error;

      setTicketSubject('');
      setTicketMessage('');
      notify('success', 'Tiket Terkirim', 'Tim Customer Service kami akan segera merespons.');
      await onRefreshData();
    } catch (err) {
      notify(
        'error',
        'Gagal Mengirim Tiket',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan tiket.'
      );
    } finally {
      setSubmittingTicket(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus:outline-none"
          >
            KANERUU TECHSTORE
          </button>

          {/* Zone 2: Single-line Text Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'catalog'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              Katalog Produk
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'orders'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              Riwayat Pesanan
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'support'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              Customer Service
            </button>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-300 hover:text-white transition-colors tabular-nums"
            >
              Keranjang ({totalCartItems})
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label="Buka keranjang belanja"
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-slate-900 border border-slate-800 rounded-lg whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>{totalCartItems}</span>
            </button>

            {profile ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[120px] truncate">{profile.full_name || 'Client'}</span>
                <LogOut className="w-3.5 h-3.5 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Masuk / Daftar</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Secondary Row */}
        <div className="md:hidden border-t border-slate-800 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`whitespace-nowrap shrink-0 py-1 ${
              activeTab === 'catalog' ? 'text-blue-400 font-semibold' : 'text-slate-300'
            }`}
          >
            Katalog Produk
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`whitespace-nowrap shrink-0 py-1 ${
              activeTab === 'orders' ? 'text-blue-400 font-semibold' : 'text-slate-300'
            }`}
          >
            Riwayat Pesanan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('support')}
            className={`whitespace-nowrap shrink-0 py-1 ${
              activeTab === 'support' ? 'text-blue-400 font-semibold' : 'text-slate-300'
            }`}
          >
            Customer Service
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'catalog' && (
          <>
            {/* Storefront Hero */}
            <section className="bg-slate-950 text-white border-b border-slate-800">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase mb-3">
                    Enterprise IT Procurement
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight text-balance mb-4">
                    Solusi Perangkat IT &amp; Jaringan Berstandar Industri
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl mb-7">
                    Pengadaan perangkat keras networking, storage enterprise, monitor kalibrasi, dan periferal workstation dengan stok real-time serta penerbitan invoice resmi.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href="#katalog-perangkat"
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                    >
                      <span>Jelajahi Katalog</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    {!profile && (
                      <button
                        type="button"
                        onClick={() => onOpenAuth('register')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Daftar Akun Bisnis
                      </button>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="relative h-64 sm:h-80 lg:h-full min-h-[260px] rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
                    <img
                      src={HERO_BANNER_IMAGE}
                      alt="Perangkat IT dan jaringan enterprise KANERUU TECHSTORE"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Catalog Section */}
            <section id="katalog-perangkat" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
              {/* Filter & Search Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">Katalog Perangkat IT</h2>
                  <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
                    Menampilkan {filteredProducts.length} dari {products.length} perangkat tersedia
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama perangkat atau SKU..."
                      className="w-full sm:w-72 pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              {/* Category Segmented Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto py-4">
                {PRODUCT_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === category
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>

              {/* Supabase Permission / Error State */}
              {productsError && (
                <div className="my-6 p-6 bg-white border border-amber-300 rounded-xl">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">
                        Koneksi Tabel Supabase Memerlukan Izin Akses (RLS / GRANT)
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Pesan dari Supabase: <span className="font-mono text-red-700">{productsError}</span>.
                        Jalankan query berikut di Supabase SQL Editor agar katalog produk dapat dibaca publik dan transaksi tersimpan:
                      </p>
                      <div className="mt-3 relative bg-slate-950 text-slate-200 rounded-lg p-3.5 text-xs font-mono overflow-x-auto">
                        <pre className="whitespace-pre-wrap">{SUPABASE_SQL_SETUP}</pre>
                        <button
                          type="button"
                          onClick={handleCopySql}
                          className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-sans font-semibold rounded-md transition-colors"
                        >
                          {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedSql ? 'SQL Disalin' : 'Salin SQL Konfigurasi'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Loading Skeletons */}
              {productsLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-4">
                  {[1, 2, 3, 4, 5, 6].map((idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[4/3] bg-slate-200" />
                      <div className="p-5 space-y-3">
                        <div className="h-3 bg-slate-200 rounded w-1/3" />
                        <div className="h-5 bg-slate-200 rounded w-3/4" />
                        <div className="h-4 bg-slate-200 rounded w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="my-8 bg-white border border-slate-200 rounded-xl p-12 text-center">
                  <Package className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-slate-900">
                    Tidak ada perangkat yang sesuai
                  </h3>
                  <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                    {products.length === 0
                      ? 'Belum ada data produk di tabel products Supabase Anda. Tambahkan produk melalui Dashboard Admin.'
                      : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
                  </p>
                </div>
              ) : (
                /* Product Grid */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-4">
                  {filteredProducts.map((product) => {
                    const inCartQty =
                      cart.find((c) => c.product.id === product.id)?.quantity || 0;
                    const maxReached = inCartQty >= product.stock;
                    const outOfStock = product.stock <= 0;

                    return (
                      <article
                        key={product.id}
                        className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenProductDetail(product)}
                          className="aspect-[4/3] w-full bg-slate-100 overflow-hidden text-left focus:outline-none"
                        >
                          <img
                            src={product.image_url || getFallbackProductImage(product.category)}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const target = e.currentTarget;
                              const fallback = getFallbackProductImage(product.category);
                              if (target.src !== window.location.origin + fallback) {
                                target.src = fallback;
                              }
                            }}
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        </button>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                              <span className="font-semibold text-blue-700">{product.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{product.sku}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`tabular-nums font-medium ${
                                  outOfStock ? 'text-red-600' : 'text-slate-600'
                                }`}
                              >
                                {outOfStock ? 'Stok Habis' : `Stok ${product.stock}`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOpenProductDetail(product)}
                              className="text-left focus:outline-none"
                            >
                              <h3 className="text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-2">
                                {product.name}
                              </h3>
                            </button>

                            {product.description && (
                              <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                                {product.description}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                            <p className="text-base font-mono font-bold text-slate-900 tabular-nums">
                              {formatIDR(product.price)}
                            </p>

                            <button
                              type="button"
                              disabled={outOfStock || maxReached}
                              onClick={() => onAddToCart(product, 1)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>
                                {outOfStock
                                  ? 'Habis'
                                  : maxReached
                                  ? 'Maks Stok'
                                  : 'Tambah'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* Order History Tab */}
        {activeTab === 'orders' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Riwayat Pesanan &amp; Invoice</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Pantau status pemesanan perangkat IT dan cetak invoice resmi Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Kembali ke Katalog
              </button>
            </div>

            {!profile ? (
              <div className="my-8 bg-white border border-slate-200 rounded-xl p-10 text-center">
                <FileText className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-900">
                  Masuk untuk Melihat Riwayat Pesanan
                </h3>
                <p className="text-sm text-slate-600 mt-1 mb-5">
                  Riwayat transaksi dan invoice resmi tersimpan pada akun Client Anda.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  Masuk Sekarang
                </button>
              </div>
            ) : ordersLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Memuat riwayat pesanan...
              </div>
            ) : orders.length === 0 ? (
              <div className="my-8 bg-white border border-slate-200 rounded-xl p-10 text-center">
                <Package className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-900">Belum Ada Pesanan</h3>
                <p className="text-sm text-slate-600 mt-1 mb-5">
                  Anda belum melakukan pemesanan perangkat di KANERUU TECHSTORE.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  Belanja Sekarang
                </button>
              </div>
            ) : (
              <div className="mt-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-5">No. Invoice</th>
                        <th className="py-3.5 px-5">Tanggal</th>
                        <th className="py-3.5 px-5">Pembayaran</th>
                        <th className="py-3.5 px-5">Status</th>
                        <th className="py-3.5 px-5 text-right">Total Tagihan</th>
                        <th className="py-3.5 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {orders.map((order) => {
                        const isPaidOrProcessed =
                          order.status === 'Paid' ||
                          order.status === 'Processing' ||
                          order.status === 'Completed';
                        const isPending = order.status === 'Pending';
                        const canCancel =
                          order.status !== 'Cancelled' && order.status !== 'Completed';

                        return (
                          <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-4 px-5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                              {order.invoice_number}
                            </td>
                            <td className="py-4 px-5 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateID(order.created_at)}
                            </td>
                            <td className="py-4 px-5 text-xs text-slate-700 whitespace-nowrap">
                              {order.payment_method}
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              <OrderStatusLabel status={order.status} />
                            </td>
                            <td className="py-4 px-5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatIDR(order.total_amount)}
                            </td>
                            <td className="py-4 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                {isPaidOrProcessed && (
                                  <button
                                    type="button"
                                    onClick={() => onViewInvoice(order)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Lihat Invoice</span>
                                  </button>
                                )}

                                {isPending && (
                                  <button
                                    type="button"
                                    onClick={() => onPayOrder(order)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" />
                                    <span>Bayar Sekarang</span>
                                  </button>
                                )}

                                {canCancel && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenCancelModal(order)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Batalkan Pesanan</span>
                                  </button>
                                )}

                                {!isPaidOrProcessed && !isPending && !canCancel && (
                                  <span className="text-xs text-slate-400">Dibatalkan</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Customer Service Tab */}
        {activeTab === 'support' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="pb-6 border-b border-slate-200">
              <h2 className="text-2xl font-bold text-slate-900">Customer Service &amp; Bantuan</h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Kirim pertanyaan teknis, garansi, atau kendala pengiriman. Balasan admin tampil secara real-time.
              </p>
            </div>

            {!profile ? (
              <div className="my-8 bg-white border border-slate-200 rounded-xl p-10 text-center">
                <Headphones className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-900">
                  Masuk untuk Mengakses Tiket Bantuan
                </h3>
                <p className="text-sm text-slate-600 mt-1 mb-5">
                  Atau gunakan tombol WhatsApp CS di pojok kanan bawah untuk konsultasi langsung.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  Masuk ke Akun
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Create Ticket Form */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
                  <h3 className="text-base font-bold text-slate-900 mb-1">Buat Tiket Baru</h3>
                  <p className="text-xs text-slate-500 mb-5">
                    Sampaikan pertanyaan atau nomor invoice terkait kendala Anda.
                  </p>
                  <form onSubmit={handleSubmitTicket} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Subjek Pertanyaan
                      </label>
                      <input
                        type="text"
                        required
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        placeholder="Contoh: Konfirmasi Garansi Switch 24-Port"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Detail Pesan / Keluhan
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        placeholder="Jelaskan kebutuhan teknis atau kendala Anda secara rinci..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingTicket}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-lg transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      <span>{submittingTicket ? 'Mengirim...' : 'Kirim Tiket Bantuan'}</span>
                    </button>
                  </form>
                </div>

                {/* Live Tickets List */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900">
                      Daftar Tiket Anda ({tickets.length})
                    </h3>
                  </div>

                  {ticketsLoading ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      Memuat tiket...
                    </div>
                  ) : tickets.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      Belum ada tiket bantuan yang dikirim.
                    </div>
                  ) : (
                    tickets.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">{ticket.subject}</h4>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              {formatDateID(ticket.created_at)}
                            </p>
                          </div>
                          <TicketStatusLabel status={ticket.status} />
                        </div>

                        <p className="text-sm text-slate-700 leading-relaxed">{ticket.message}</p>

                        {ticket.admin_reply ? (
                          <div className="pt-3 border-t border-slate-200 bg-slate-50 -mx-5 -mb-5 px-5 py-4 rounded-b-xl">
                            <p className="text-xs font-semibold text-blue-700 mb-1">
                              Balasan Tim Admin / CS
                            </p>
                            <p className="text-sm text-slate-800 leading-relaxed">
                              {ticket.admin_reply}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 pt-2 border-t border-slate-100">
                            Menunggu balasan dari tim Customer Service...
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="no-print bg-slate-950 text-slate-400 border-t border-slate-800 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-slate-200 font-semibold">
            <Cpu className="w-4 h-4 text-blue-500" />
            <span>KANERUU TECHSTORE · Solusi Perangkat IT &amp; Jaringan</span>
          </div>
          <p>© {new Date().getFullYear()} KANERUU TECHSTORE. Seluruh hak cipta dilindungi.</p>
        </div>
      </footer>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="aspect-[4/3] md:aspect-auto bg-slate-100">
                <img
                  src={selectedProduct.image_url || getFallbackProductImage(selectedProduct.category)}
                  alt={selectedProduct.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = getFallbackProductImage(selectedProduct.category);
                  }}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-6 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-blue-700">
                      {selectedProduct.category} · {selectedProduct.sku}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(null)}
                      aria-label="Tutup detail produk"
                      className="text-slate-400 hover:text-slate-700 p-1 -mr-1 -mt-1"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 mt-1">
                    {selectedProduct.name}
                  </h3>
                  <p className="text-xl font-mono font-bold text-blue-700 mt-2 tabular-nums">
                    {formatIDR(selectedProduct.price)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    Ketersediaan stok: {selectedProduct.stock} unit
                  </p>
                  <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                    {selectedProduct.description ||
                      'Perangkat keras IT bergaransi resmi dengan dukungan teknis KANERUU TECHSTORE.'}
                  </p>
                </div>

                {selectedProduct.stock > 0 ? (
                  <div className="space-y-3 pt-4 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Jumlah Unit</span>
                      <div className="flex items-center border border-slate-300 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                          className="p-2 text-slate-600 hover:text-slate-900"
                          aria-label="Kurangi jumlah"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-sm font-mono font-semibold tabular-nums">
                          {detailQty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailQty((q) => Math.min(selectedProduct.stock, q + 1))
                          }
                          className="p-2 text-slate-600 hover:text-slate-900"
                          aria-label="Tambah jumlah"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onAddToCart(selectedProduct, detailQty);
                        setSelectedProduct(null);
                      }}
                      className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
                    >
                      Masukkan ke Keranjang
                    </button>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-slate-200 text-center text-xs font-semibold text-red-600">
                    Stok perangkat sedang habis
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Item Cart & Checkout Slide-Over Drawer */}
      {isCartOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Keranjang Belanja"
        >
          <div className="w-full max-w-lg bg-white h-full flex flex-col shadow-2xl border-l border-slate-200">
            {/* Drawer Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="w-5 h-5 text-blue-400" />
                <h2 className="text-base font-semibold">
                  Keranjang Belanja ({totalCartItems})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Tutup keranjang"
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cart Items & Checkout Form */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {cart.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingCart className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-900">Keranjang Anda kosong</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Pilih perangkat IT dari katalog untuk memulai transaksi.
                  </p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-slate-200">
                    {cart.map((item) => (
                      <div key={item.product.id} className="py-4 first:pt-0 flex gap-3.5">
                        <img
                          src={
                            item.product.image_url ||
                            getFallbackProductImage(item.product.category)
                          }
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = getFallbackProductImage(item.product.category);
                          }}
                          className="w-16 h-16 rounded-lg object-cover bg-slate-100 border border-slate-200 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-semibold text-slate-900 truncate">
                              {item.product.name}
                            </h4>
                            <button
                              type="button"
                              onClick={() => onRemoveFromCart(item.product.id)}
                              aria-label={`Hapus ${item.product.name}`}
                              className="text-slate-400 hover:text-red-600 p-0.5 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                            {formatIDR(item.product.price)} · Maks {item.product.stock}
                          </p>
                          <div className="flex items-center justify-between mt-2.5">
                            <div className="inline-flex items-center border border-slate-300 rounded-md">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCartQty(item.product.id, item.quantity - 1)
                                }
                                className="p-1.5 text-slate-600 hover:text-slate-900"
                                aria-label="Kurangi"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-mono font-semibold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={item.quantity >= item.product.stock}
                                onClick={() =>
                                  onUpdateCartQty(item.product.id, item.quantity + 1)
                                }
                                className="p-1.5 text-slate-600 hover:text-slate-900 disabled:text-slate-300"
                                aria-label="Tambah"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <p className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                              {formatIDR(item.product.price * item.quantity)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Summary Breakdown */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatIDR(cartSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>PPN (11%)</span>
                      <span className="font-mono tabular-nums">{formatIDR(cartTax)}</span>
                    </div>
                    <div className="flex justify-between pt-2.5 border-t border-slate-200 font-bold text-slate-900 text-base">
                      <span>Total Akhir</span>
                      <span className="font-mono tabular-nums text-blue-700">
                        {formatIDR(cartGrandTotal)}
                      </span>
                    </div>
                  </div>

                  {/* Checkout Form */}
                  {!profile ? (
                    <div className="border border-blue-200 bg-blue-50 rounded-xl p-4 text-center space-y-3">
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Anda harus masuk sebagai <span className="font-semibold">Client</span> untuk melanjutkan checkout dan mencetak invoice resmi.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCartOpen(false);
                          onOpenAuth('login');
                        }}
                        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
                      >
                        Masuk / Daftar untuk Checkout
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleCheckout} className="space-y-4 pt-2 border-t border-slate-200">
                      <h3 className="text-sm font-bold text-slate-900">Informasi Pengiriman</h3>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          No. WhatsApp Penerima
                        </label>
                        <input
                          type="tel"
                          required
                          value={customerWhatsapp || profile.phone || ''}
                          onChange={(e) => setCustomerWhatsapp(e.target.value)}
                          placeholder="081234567890"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Alamat Pengiriman Lengkap
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          placeholder="Nama jalan, gedung/lantai, kecamatan, kota, kode pos..."
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Metode Pembayaran
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          <option value="Transfer Bank BCA">Transfer Bank BCA</option>
                          <option value="Transfer Bank Mandiri">Transfer Bank Mandiri</option>
                          <option value="QRIS">QRIS</option>
                          <option value="COD">COD (Bayar di Tempat)</option>
                        </select>
                      </div>

                      <button
                        type="submit"
                        disabled={checkingOut}
                        className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-lg transition-colors"
                      >
                        {checkingOut ? 'Memproses Pesanan...' : 'Lanjut ke Pembayaran'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order & Refund Modal */}
      {cancelModalOrder && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">
                  {cancelRefundStep
                    ? 'Pengajuan Pengembalian Dana (Refund)'
                    : 'Konfirmasi Pembatalan Pesanan'}
                </h3>
                <p className="text-xs font-mono text-slate-400">
                  {cancelModalOrder.invoice_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCancelModalOrder(null);
                  setCancelRefundStep(false);
                }}
                aria-label="Tutup modal pembatalan"
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {cancelModalOrder.status === 'Pending' && !cancelRefundStep ? (
                <>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    Anda yakin ingin membatalkan pesanan{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {cancelModalOrder.invoice_number}
                    </span>{' '}
                    senilai{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatIDR(cancelModalOrder.total_amount)}
                    </span>
                    ? Status pesanan akan diubah menjadi <span className="font-semibold">Cancelled</span> dan seluruh stok perangkat akan dikembalikan ke gudang.
                  </p>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setCancelModalOrder(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                    >
                      Kembali
                    </button>
                    <button
                      type="button"
                      disabled={cancellingOrder}
                      onClick={() => handleConfirmCancelOrder(cancelModalOrder, false)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-lg"
                    >
                      {cancellingOrder ? 'Membatalkan...' : 'Ya, Batalkan Pesanan'}
                    </button>
                  </div>
                </>
              ) : !cancelRefundStep ? (
                <>
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 leading-relaxed space-y-1.5">
                    <p className="font-bold">Pesanan Sudah Dibayar ({cancelModalOrder.status})</p>
                    <p>
                      Membatalkan pesanan ini akan mengubah status menjadi{' '}
                      <span className="font-semibold">Cancelled</span> dan mengembalikan stok produk. Karena pembayaran sebesar{' '}
                      <span className="font-mono font-bold tabular-nums">
                        {formatIDR(cancelModalOrder.total_amount)}
                      </span>{' '}
                      telah tercatat, silakan lanjutkan menghubungi{' '}
                      <span className="font-semibold">Customer Service</span> untuk memproses pengembalian dana (refund).
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setCancelModalOrder(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                    >
                      Kembali
                    </button>
                    <button
                      type="button"
                      disabled={cancellingOrder}
                      onClick={() => handleConfirmCancelOrder(cancelModalOrder, true)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-lg"
                    >
                      {cancellingOrder
                        ? 'Memproses Pembatalan...'
                        : 'Batalkan Pesanan & Lanjut Pengajuan Refund'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    Pesanan{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {cancelModalOrder.invoice_number}
                    </span>{' '}
                    telah dibatalkan dan stok produk telah dikembalikan. Silakan ajukan pengembalian dana (refund) sebesar{' '}
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatIDR(cancelModalOrder.total_amount)}
                    </span>{' '}
                    melalui salah satu saluran Customer Service berikut:
                  </p>

                  <div className="space-y-2.5 pt-2">
                    <a
                      href={`https://wa.me/${
                        normalizeWhatsAppNumber(storeWhatsapp) || CS_WHATSAPP_NUMBER
                      }?text=${encodeURIComponent(
                        `Halo Tim CS KANERUU TECHSTORE, saya ingin mengajukan refund untuk pesanan yang dibatalkan:\n- No. Invoice: ${cancelModalOrder.invoice_number}\n- Total Pembayaran: ${formatIDR(cancelModalOrder.total_amount)}\n- Metode Pembayaran: ${cancelModalOrder.payment_method}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Hubungi CS via WhatsApp (Ajukan Refund)</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleOpenRefundTicket(cancelModalOrder)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      <Headphones className="w-4 h-4" />
                      <span>Buat Tiket Refund di Customer Service</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
