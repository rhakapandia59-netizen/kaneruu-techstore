import React, { useState, useMemo, useEffect } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Boxes,
  Headphones,
  UserCheck,
  LogOut,
  RefreshCw,
  FileText,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Search,
  Send,
  ShieldCheck,
  Menu,
  ChevronDown,
  ChevronUp,
  MessageCircle,
} from 'lucide-react';
import {
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  Profile,
  SupportTicket,
} from '../types/database';
import {
  formatDateID,
  formatIDR,
  getFallbackProductImage,
  normalizeWhatsAppNumber,
} from '../utils/format';
import { supabase } from '../lib/supabase';
import { AccountStatusLabel, OrderStatusLabel, TicketStatusLabel } from './StatusText';

interface AdminDashboardProps {
  profile: Profile;
  products: Product[];
  orders: Order[];
  tickets: SupportTicket[];
  profiles: Profile[];
  loading: boolean;
  storeWhatsapp: string;
  onUpdateStoreWhatsapp: (nextNumber: string) => boolean;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
  onViewInvoice: (order: Order) => void;
  notify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

type DashboardTab = 'overview' | 'orders' | 'inventory' | 'support' | 'users';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Paid',
  'Processing',
  'Completed',
  'Cancelled',
];

const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Networking',
  'Peripherals',
  'Storage',
  'Accessories',
  'Monitors',
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  profile,
  products,
  orders,
  tickets,
  profiles,
  loading,
  storeWhatsapp,
  onUpdateStoreWhatsapp,
  onRefresh,
  onLogout,
  onViewInvoice,
  notify,
}) => {
  const isAdmin = profile.role === 'admin';
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [waDraft, setWaDraft] = useState(storeWhatsapp);

  useEffect(() => {
    setWaDraft(storeWhatsapp);
  }, [storeWhatsapp]);

  // Orders filters & expanded row
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('All');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Inventory state
  const [productSearch, setProductSearch] = useState('');
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [savingStockId, setSavingStockId] = useState<string | null>(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // Product Form fields (Admin)
  const [formSku, setFormSku] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<string>('Networking');
  const [formPrice, setFormPrice] = useState('');
  const [formStock, setFormStock] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formDescription, setFormDescription] = useState('');

  // Support tickets state
  const [ticketFilter, setTicketFilter] = useState<'All' | 'Open' | 'Answered'>('All');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);

  // User approvals state (Admin only)
  const [userStatusFilter, setUserStatusFilter] = useState<'pending' | 'All' | 'approved' | 'rejected'>('pending');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // KPI Metrics
  const kpis = useMemo(() => {
    const totalRevenue = orders
      .filter((o) => o.status === 'Paid' || o.status === 'Completed')
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const openTicketsCount = tickets.filter((t) => t.status === 'Open').length;
    const totalStockUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
    const pendingApprovals = profiles.filter((u) => u.status === 'pending').length;

    return {
      totalRevenue,
      totalOrders: orders.length,
      totalProducts: products.length,
      totalStockUnits,
      openTicketsCount,
      pendingApprovals,
    };
  }, [orders, products, tickets, profiles]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus = orderStatusFilter === 'All' || o.status === orderStatusFilter;
      const matchQuery =
        !q ||
        o.invoice_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_whatsapp.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => ticketFilter === 'All' || t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const filteredUsers = useMemo(() => {
    const sorted = [...profiles].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return 0;
    });
    return sorted.filter(
      (u) => userStatusFilter === 'All' || u.status === userStatusFilter
    );
  }, [profiles, userStatusFilter]);

  // Handlers
  const handleOrderStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingOrderId(orderId);
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: nextStatus })
        .eq('id', orderId);

      if (error) throw error;
      notify('success', 'Status Pesanan Diperbarui', `Status diubah menjadi ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        'Gagal Memperbarui Status',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSaveStockOnly = async (product: Product) => {
    const rawVal = stockDrafts[product.id];
    const parsed = Number(rawVal !== undefined ? rawVal : product.stock);
    if (!Number.isInteger(parsed) || parsed < 0) {
      notify('error', 'Stok Tidak Valid', 'Masukkan angka stok minimal 0.');
      return;
    }

    setSavingStockId(product.id);
    try {
      const { error } = await supabase
        .from('products')
        .update({ stock: parsed })
        .eq('id', product.id);

      if (error) throw error;
      notify('success', 'Stok Diperbarui', `Stok ${product.name} kini ${parsed} unit.`);
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        'Gagal Menyimpan Stok',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setSavingStockId(null);
    }
  };

  const openAddProductModal = () => {
    setEditingProduct(null);
    setFormSku('');
    setFormName('');
    setFormCategory('Networking');
    setFormPrice('');
    setFormStock('');
    setFormImageUrl('');
    setFormDescription('');
    setProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setFormSku(product.sku);
    setFormName(product.name);
    setFormCategory(product.category);
    setFormPrice(String(product.price));
    setFormStock(String(product.stock));
    setFormImageUrl(product.image_url || '');
    setFormDescription(product.description || '');
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    const priceNum = Number(formPrice);
    const stockNum = Number(formStock);
    if (!formSku.trim() || !formName.trim() || priceNum < 0 || stockNum < 0) {
      notify('error', 'Data Produk Tidak Valid', 'Lengkapi SKU, nama, harga, dan stok.');
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        sku: formSku.trim(),
        name: formName.trim(),
        category: formCategory,
        price: priceNum,
        stock: stockNum,
        image_url: formImageUrl.trim() || null,
        description: formDescription.trim() || null,
      };

      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editingProduct.id);
        if (error) throw error;
        notify('success', 'Produk Diperbarui', `${payload.name} berhasil disimpan.`);
      } else {
        const { error } = await supabase.from('products').insert(payload);
        if (error) throw error;
        notify('success', 'Produk Ditambahkan', `${payload.name} berhasil masuk ke katalog.`);
      }

      setProductModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        'Gagal Menyimpan Produk',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!isAdmin || !deletingProduct) return;
    setSavingProduct(true);
    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', deletingProduct.id);
      if (error) throw error;

      notify('success', 'Produk Dihapus', `${deletingProduct.name} telah dihapus.`);
      setDeletingProduct(null);
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        'Gagal Menghapus Produk',
        err instanceof Error ? err.message : 'Produk mungkin sudah terikat pada transaksi pesanan.'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleReplyTicket = async (ticket: SupportTicket) => {
    const replyText = (replyDrafts[ticket.id] ?? ticket.admin_reply ?? '').trim();
    if (!replyText) {
      notify('error', 'Balasan Kosong', 'Tulis tanggapan untuk pelanggan terlebih dahulu.');
      return;
    }

    setSavingReplyId(ticket.id);
    try {
      const { error } = await supabase
        .from('support_tickets')
        .update({
          admin_reply: replyText,
          status: 'Answered',
        })
        .eq('id', ticket.id);

      if (error) throw error;
      notify('success', 'Balasan Terkirim', `Tiket "${ticket.subject}" ditandai Answered.`);
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        'Gagal Mengirim Balasan',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setSavingReplyId(null);
    }
  };

  const handleUpdateUserStatus = async (
    targetUser: Profile,
    nextStatus: 'approved' | 'rejected'
  ) => {
    if (!isAdmin) return;
    setUpdatingUserId(targetUser.id);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ status: nextStatus })
        .eq('id', targetUser.id);

      if (error) throw error;
      notify(
        'success',
        nextStatus === 'approved' ? 'Akun Disetujui' : 'Akun Ditolak',
        `${targetUser.full_name || targetUser.id} kini berstatus ${nextStatus}.`
      );
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        'Gagal Mengubah Status Akun',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const navItems: { id: DashboardTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Ringkasan', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'orders', label: 'Manajemen Pesanan', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'inventory', label: 'Produk & Stok', icon: <Boxes className="w-4 h-4" /> },
    {
      id: 'support',
      label: 'Tiket CS',
      icon: <Headphones className="w-4 h-4" />,
      badge: kpis.openTicketsCount,
    },
    ...(isAdmin
      ? [
          {
            id: 'users' as DashboardTab,
            label: 'Persetujuan User',
            icon: <UserCheck className="w-4 h-4" />,
            badge: kpis.pendingApprovals,
          },
        ]
      : []),
  ];

  const tabTitles: Record<DashboardTab, string> = {
    overview: 'Ringkasan Operasional',
    orders: 'Manajemen Pesanan',
    inventory: isAdmin ? 'Manajemen Produk & Stok' : 'Kontrol Stok Inventaris',
    support: 'Manajemen Customer Service',
    users: 'Persetujuan Pendaftaran Akun',
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (260px) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 bg-slate-950 text-white border-r border-slate-800 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <span className="text-lg font-bold tracking-tight whitespace-nowrap">KANERUU TECHSTORE</span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="text-xs font-mono font-semibold text-blue-200 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-white truncate">
              {profile.full_name || 'Pengguna'}
            </p>
            <p className="text-xs text-slate-400 uppercase font-mono mt-0.5">{profile.role}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex bg-slate-950/70">
          <div className="w-64 bg-slate-950 text-white h-full flex flex-col border-r border-slate-800">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="text-base font-bold">KANERUU TECHSTORE</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg ${
                    activeTab === item.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-xs font-mono">{item.badge}</span>
                  )}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2 bg-slate-900 border border-slate-800 text-slate-200 text-xs font-semibold rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-400 hidden sm:inline">/</span>
              <h1 className="font-bold text-slate-900 truncate">{tabTitles[activeTab]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan Data</span>
            </button>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="no-print flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-8">
          {/* KPI Cards (Shown on Overview and Orders) */}
          {(activeTab === 'overview' || activeTab === 'orders') && (
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-slate-500">Total Pendapatan (Paid/Completed)</p>
                <p className="text-2xl font-mono font-bold text-slate-900 mt-2 tabular-nums">
                  {formatIDR(kpis.totalRevenue)}
                </p>
                <p className="text-xs text-slate-500 mt-1">Akumulasi transaksi terverifikasi</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-slate-500">Total Pesanan</p>
                <p className="text-2xl font-mono font-bold text-slate-900 mt-2 tabular-nums">
                  {kpis.totalOrders}
                </p>
                <p className="text-xs text-slate-500 mt-1">Seluruh transaksi masuk</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-slate-500">Total Produk</p>
                <p className="text-2xl font-mono font-bold text-slate-900 mt-2 tabular-nums">
                  {kpis.totalProducts}
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {kpis.totalStockUnits} unit total stok gudang
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-slate-500">Tiket CS Open</p>
                <p className="text-2xl font-mono font-bold text-blue-700 mt-2 tabular-nums">
                  {kpis.openTicketsCount}
                </p>
                <p className="text-xs text-slate-500 mt-1">Memerlukan tanggapan tim</p>
              </div>
            </section>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Recent Orders */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Pesanan Terbaru</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Kelola Semua
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-5">Invoice</th>
                        <th className="py-3 px-5">Pelanggan</th>
                        <th className="py-3 px-5">Status</th>
                        <th className="py-3 px-5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {order.invoice_number}
                          </td>
                          <td className="py-3 px-5 text-slate-700 truncate max-w-[160px]">
                            {order.customer_name}
                          </td>
                          <td className="py-3 px-5 whitespace-nowrap">
                            <OrderStatusLabel status={order.status} />
                          </td>
                          <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatIDR(order.total_amount)}
                          </td>
                        </tr>
                      ))}
                      {orders.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                            Belum ada transaksi pesanan.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Low Stock & Pending Actions */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">Stok Perangkat Menipis</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Atur Stok
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {products
                      .filter((p) => p.stock <= 5)
                      .slice(0, 5)
                      .map((product) => (
                        <div
                          key={product.id}
                          className="px-5 py-3 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{product.name}</p>
                            <p className="text-xs font-mono text-slate-500">{product.sku}</p>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                              product.stock === 0 ? 'text-red-600' : 'text-amber-700'
                            }`}
                          >
                            {product.stock} unit
                          </span>
                        </div>
                      ))}
                    {products.filter((p) => p.stock <= 5).length === 0 && (
                      <p className="px-5 py-6 text-xs text-slate-500 text-center">
                        Seluruh produk memiliki stok di atas 5 unit.
                      </p>
                    )}
                  </div>
                </div>

                {isAdmin && kpis.pendingApprovals > 0 && (
                  <div className="bg-white border border-amber-300 rounded-xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {kpis.pendingApprovals} Akun Menunggu Persetujuan
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Tinjau pendaftaran Manajer atau Admin baru.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
                    >
                      Tinjau
                    </button>
                  </div>
                )}

                {/* Store / CS Official WhatsApp Settings Card (Admin & Manager) */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <h2 className="text-sm font-bold text-slate-900">
                      Nomor WhatsApp Resmi Toko / CS
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Digunakan sebagai tujuan resmi tombol Kirim WhatsApp pada Invoice, Floating CS, dan pengajuan Refund.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUpdateStoreWhatsapp(waDraft);
                    }}
                    className="space-y-2.5"
                  >
                    <input
                      type="tel"
                      required
                      value={waDraft}
                      onChange={(e) => setWaDraft(e.target.value)}
                      placeholder="089525986114"
                      aria-label="Nomor WhatsApp Resmi Toko"
                      className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-slate-500 truncate">
                        wa.me/{normalizeWhatsAppNumber(waDraft) || '-'}
                      </span>
                      <button
                        type="submit"
                        disabled={waDraft.trim() === storeWhatsapp.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan Nomor</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* ORDERS MANAGEMENT TAB */}
          {activeTab === 'orders' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari nomor invoice, nama pembeli, atau WA..."
                    className="w-full sm:w-80 pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(['All', ...ORDER_STATUSES] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setOrderStatusFilter(status)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        orderStatusFilter === status
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5">Invoice</th>
                      <th className="py-3.5 px-5">Pelanggan</th>
                      <th className="py-3.5 px-5">Pembayaran</th>
                      <th className="py-3.5 px-5">Status</th>
                      <th className="py-3.5 px-5 text-right">Total</th>
                      <th className="py-3.5 px-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredOrders.map((order) => {
                      const isExpanded = expandedOrderId === order.id;
                      return (
                        <React.Fragment key={order.id}>
                          <tr className="hover:bg-slate-50/80">
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <p className="font-mono font-semibold text-slate-900 text-xs">
                                {order.invoice_number}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                {formatDateID(order.created_at)}
                              </p>
                            </td>
                            <td className="py-3.5 px-5">
                              <p className="font-semibold text-slate-900">{order.customer_name}</p>
                              <p className="text-xs font-mono text-slate-500">
                                {order.customer_whatsapp}
                              </p>
                            </td>
                            <td className="py-3.5 px-5 text-xs text-slate-700 whitespace-nowrap">
                              {order.payment_method}
                            </td>
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <select
                                value={order.status}
                                disabled={updatingOrderId === order.id}
                                onChange={(e) =>
                                  handleOrderStatusChange(
                                    order.id,
                                    e.target.value as OrderStatus
                                  )
                                }
                                aria-label={`Ubah status pesanan ${order.invoice_number}`}
                                className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                              >
                                {ORDER_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatIDR(order.total_amount)}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedOrderId(isExpanded ? null : order.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                                >
                                  <span>Item ({(order.order_items || []).length})</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                {order.status === 'Paid' ||
                                order.status === 'Processing' ||
                                order.status === 'Completed' ? (
                                  <button
                                    type="button"
                                    onClick={() => onViewInvoice(order)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Invoice</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-1.5 text-xs font-medium text-slate-400">
                                    {order.status === 'Cancelled' ? 'Dibatalkan' : 'Belum Lunas'}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50">
                              <td colSpan={6} className="px-6 py-4">
                                <p className="text-xs font-semibold text-slate-700 mb-2">
                                  Alamat Pengiriman: {order.shipping_address}
                                </p>
                                <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                        <th className="py-2 px-3 text-left">Produk</th>
                                        <th className="py-2 px-3 text-right">Qty</th>
                                        <th className="py-2 px-3 text-right">Harga Satuan</th>
                                        <th className="py-2 px-3 text-right">Subtotal</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {(order.order_items || []).map((item, idx) => (
                                        <tr key={item.id || idx}>
                                          <td className="py-2 px-3 font-medium text-slate-900">
                                            {item.product_name}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                                            {item.quantity}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                                            {formatIDR(item.unit_price)}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                                            {formatIDR(item.total_price)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                          Tidak ada transaksi yang cocok dengan filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* INVENTORY / PRODUCTS TAB */}
          {activeTab === 'inventory' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Cari nama produk, SKU, atau kategori..."
                    className="w-full sm:w-80 pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {isAdmin ? (
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Produk Baru</span>
                  </button>
                ) : (
                  <p className="text-xs text-slate-600 font-medium">
                    Mode Manajer: Anda memiliki akses pembaruan jumlah stok produk.
                  </p>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5">Perangkat</th>
                      <th className="py-3.5 px-5">SKU</th>
                      <th className="py-3.5 px-5">Kategori</th>
                      <th className="py-3.5 px-5 text-right">Harga</th>
                      <th className="py-3.5 px-5 text-right">Stok</th>
                      <th className="py-3.5 px-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredProducts.map((product) => {
                      const draftVal =
                        stockDrafts[product.id] !== undefined
                          ? stockDrafts[product.id]
                          : String(product.stock);
                      const stockChanged = Number(draftVal) !== product.stock;

                      return (
                        <tr key={product.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <img
                                src={
                                  product.image_url ||
                                  getFallbackProductImage(product.category)
                                }
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.src = getFallbackProductImage(
                                    product.category
                                  );
                                }}
                                className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200 shrink-0"
                              />
                              <span className="font-semibold text-slate-900">{product.name}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {product.sku}
                          </td>
                          <td className="py-3.5 px-5 text-xs text-slate-700 whitespace-nowrap">
                            {product.category}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatIDR(product.price)}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {isAdmin ? (
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  product.stock === 0
                                    ? 'text-red-600'
                                    : product.stock <= 5
                                    ? 'text-amber-700'
                                    : 'text-slate-900'
                                }`}
                              >
                                {product.stock}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                value={draftVal}
                                onChange={(e) =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [product.id]: e.target.value,
                                  }))
                                }
                                aria-label={`Stok untuk ${product.name}`}
                                className="w-20 px-2.5 py-1 text-right font-mono text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
                              />
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {isAdmin ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditProductModal(product)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingProduct(product)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!stockChanged || savingStockId === product.id}
                                onClick={() => handleSaveStockOnly(product)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {savingStockId === product.id ? 'Menyimpan...' : 'Simpan Stok'}
                                </span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredProducts.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                          Tidak ada produk ditemukan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* CUSTOMER SERVICE TAB */}
          {activeTab === 'support' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-1.5">
                  {(['All', 'Open', 'Answered'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setTicketFilter(status)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                        ticketFilter === status
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 tabular-nums">
                  Menampilkan {filteredTickets.length} tiket
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {filteredTickets.map((ticket) => {
                  const draft = replyDrafts[ticket.id] ?? ticket.admin_reply ?? '';
                  return (
                    <div
                      key={ticket.id}
                      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                            <span className="font-semibold text-slate-800">
                              {ticket.customer_name}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDateID(ticket.created_at)}</span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{ticket.subject}</h3>
                        </div>
                        <TicketStatusLabel status={ticket.status} />
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{ticket.message}</p>

                      <div className="pt-4 border-t border-slate-200 space-y-3">
                        <label className="block text-xs font-semibold text-slate-700">
                          Balasan Admin / Customer Service
                        </label>
                        <textarea
                          rows={2}
                          value={draft}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [ticket.id]: e.target.value,
                            }))
                          }
                          placeholder="Tulis balasan resmi untuk pelanggan..."
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingReplyId === ticket.id}
                            onClick={() => handleReplyTicket(ticket)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-semibold rounded-lg transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {savingReplyId === ticket.id
                                ? 'Mengirim...'
                                : ticket.status === 'Answered'
                                ? 'Perbarui Balasan'
                                : 'Kirim Balasan & Tandai Answered'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredTickets.length === 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    Tidak ada tiket bantuan pada kategori ini.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* USER APPROVAL TAB (ADMIN ONLY) */}
          {activeTab === 'users' && isAdmin && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Daftar Pendaftaran Pengguna &amp; Persetujuan
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Setujui atau tolak pendaftaran akun Manajer, Admin, dan Client.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['pending', 'All', 'approved', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setUserStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                        userStatusFilter === st
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5">Nama Lengkap</th>
                      <th className="py-3.5 px-5">No. WhatsApp</th>
                      <th className="py-3.5 px-5">Role</th>
                      <th className="py-3.5 px-5">Status</th>
                      <th className="py-3.5 px-5 text-right">Persetujuan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredUsers.map((userRow) => {
                      const isSelf = userRow.id === profile.id;
                      return (
                        <tr key={userRow.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-slate-900">
                              {userRow.full_name || 'Tanpa Nama'}
                            </p>
                            {userRow.email && (
                              <p className="text-xs text-slate-500">{userRow.email}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {userRow.phone || '-'}
                          </td>
                          <td className="py-3.5 px-5 font-mono text-xs font-semibold uppercase text-slate-800 whitespace-nowrap">
                            {userRow.role}
                          </td>
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <AccountStatusLabel status={userRow.status} />
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {isSelf ? (
                              <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Akun Aktif Anda
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-2">
                                {userRow.status !== 'approved' && (
                                  <button
                                    type="button"
                                    disabled={updatingUserId === userRow.id}
                                    onClick={() => handleUpdateUserStatus(userRow, 'approved')}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                )}
                                {userRow.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={updatingUserId === userRow.id}
                                    onClick={() => handleUpdateUserStatus(userRow, 'rejected')}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                          Tidak ada data user pada filter status ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Add / Edit Product Modal (Admin Only) */}
      {productModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingProduct ? 'Edit Detail Produk' : 'Tambah Produk Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    placeholder="NET-SW-24P"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Perangkat
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Cisco Catalyst 24-Port Managed Switch"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="4500000"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jumlah Stok
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    placeholder="15"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Gambar Produk (opsional)
                </label>
                <input
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="https://... (kosongkan untuk gambar kategori default)"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Teknis
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Spesifikasi port, garansi, dan kompatibilitas perangkat..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-semibold rounded-lg"
                >
                  {savingProduct ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Admin Only) */}
      {deletingProduct && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl p-6">
            <h3 className="text-base font-bold text-slate-900">Hapus Produk dari Katalog?</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Anda akan menghapus <span className="font-semibold">{deletingProduct.name}</span> (SKU:{' '}
              <span className="font-mono">{deletingProduct.sku}</span>). Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingProduct}
                onClick={handleDeleteProduct}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-lg"
              >
                {savingProduct ? 'Menghapus...' : 'Ya, Hapus Produk'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
