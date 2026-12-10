import { useState, useEffect, useCallback } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import {
  CartItem,
  Order,
  Product,
  Profile,
  SupportTicket,
  ToastMessage,
  ToastType,
} from './types/database';
import { ToastContainer } from './components/Toast';
import { AuthModal } from './components/AuthModal';
import { AccountStatusScreen } from './components/AccountStatusScreen';
import { ClientStorefront } from './components/ClientStorefront';
import { AdminDashboard } from './components/AdminDashboard';
import { InvoiceModal, isOrderInvoiceAllowed } from './components/InvoiceModal';
import { PaymentModal } from './components/PaymentModal';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { DEFAULT_STORE_WHATSAPP, normalizeWhatsAppNumber } from './utils/format';

const CART_STORAGE_KEY = 'kaneruu_techstore_cart_v1';
const STORE_WHATSAPP_STORAGE_KEY = 'kaneruu_store_whatsapp_v1';

export default function App() {
  useEffect(() => {
    document.title = 'KANERUU TECHSTORE — Sistem Informasi Penjualan & Inventaris Perangkat IT';
  }, []);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);

  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [activePaymentOrder, setActivePaymentOrder] = useState<Order | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<Order | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const [storeWhatsapp, setStoreWhatsapp] = useState<string>(() => {
    try {
      return localStorage.getItem(STORE_WHATSAPP_STORAGE_KEY) || DEFAULT_STORE_WHATSAPP;
    } catch {
      return DEFAULT_STORE_WHATSAPP;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORE_WHATSAPP_STORAGE_KEY, storeWhatsapp);
    } catch {
      // Ignore storage quota errors
    }
  }, [storeWhatsapp]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORE_WHATSAPP_STORAGE_KEY && e.newValue) {
        setStoreWhatsapp(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const notify = useCallback((type: ToastType, title: string, message?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleUpdateStoreWhatsapp = useCallback(
    (nextNumber: string): boolean => {
      const cleaned = nextNumber.trim();
      const normalized = normalizeWhatsAppNumber(cleaned);
      if (!normalized || normalized.length < 9) {
        notify(
          'error',
          'Nomor WhatsApp Tidak Valid',
          'Masukkan nomor WhatsApp yang valid (minimal 9 digit).'
        );
        return false;
      }
      setStoreWhatsapp(cleaned);
      notify(
        'success',
        'Nomor WhatsApp Resmi Diperbarui',
        `Nomor toko/CS disinkronkan ke ${cleaned} (wa.me/${normalized}).`
      );
      return true;
    },
    [notify]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError(null);
    try {
      const { data, error } = await supabase
        .from('products')
        .select('id, sku, name, category, price, stock, image_url, description, created_at')
        .order('created_at', { ascending: false });

      if (error) {
        setProductsError(error.message);
        setProducts([]);
      } else {
        setProducts((data as Product[]) || []);
      }
    } catch (err) {
      setProductsError(err instanceof Error ? err.message : 'Gagal memuat produk.');
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const loadUserProfile = useCallback(async (currentSession: Session | null): Promise<Profile | null> => {
    if (!currentSession?.user) {
      setProfile(null);
      return null;
    }

    const user = currentSession.user;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, status, created_at')
      .eq('id', user.id)
      .maybeSingle();

    if (data) {
      const prof = data as Profile;
      setProfile(prof);
      return prof;
    }

    // Fallback if profile trigger has not yet created row
    if (!error || error.code === 'PGRST116') {
      const meta = user.user_metadata || {};
      const role = meta.role === 'admin' || meta.role === 'manager' ? meta.role : 'client';
      const fallbackProfile: Profile = {
        id: user.id,
        full_name: meta.full_name || user.email || 'Pengguna',
        email: user.email || null,
        phone: meta.phone || '',
        role,
        status: role === 'client' ? 'approved' : 'pending',
      };

      const { data: inserted } = await supabase
        .from('profiles')
        .upsert(fallbackProfile)
        .select()
        .maybeSingle();

      const resolved = (inserted as Profile) || fallbackProfile;
      setProfile(resolved);
      return resolved;
    }

    return null;
  }, []);

  const fetchRoleData = useCallback(async (activeProfile: Profile | null) => {
    if (!activeProfile || activeProfile.status !== 'approved') {
      setOrders([]);
      setTickets([]);
      setAllProfiles([]);
      return;
    }

    const isStaff = activeProfile.role === 'manager' || activeProfile.role === 'admin';
    setOrdersLoading(true);
    setTicketsLoading(true);
    if (isStaff) setDashboardLoading(true);

    try {
      // Fetch orders (with order_items)
      let ordersQuery = supabase
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false });

      if (!isStaff) {
        ordersQuery = ordersQuery.eq('user_id', activeProfile.id);
      }

      const { data: ordersData, error: ordersErr } = await ordersQuery;
      if (!ordersErr && ordersData) {
        setOrders(ordersData as Order[]);
      }

      // Fetch support tickets
      let ticketsQuery = supabase
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false });

      if (!isStaff) {
        ticketsQuery = ticketsQuery.eq('user_id', activeProfile.id);
      }

      const { data: ticketsData, error: ticketsErr } = await ticketsQuery;
      if (!ticketsErr && ticketsData) {
        setTickets(ticketsData as SupportTicket[]);
      }

      // Fetch all profiles for Admin approval management
      if (activeProfile.role === 'admin') {
        const { data: profilesData, error: profilesErr } = await supabase
          .from('profiles')
          .select('id, full_name, email, phone, role, status, created_at')
          .order('created_at', { ascending: false });

        if (!profilesErr && profilesData) {
          setAllProfiles(profilesData as Profile[]);
        }
      } else {
        setAllProfiles([]);
      }
    } finally {
      setOrdersLoading(false);
      setTicketsLoading(false);
      setDashboardLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await fetchProducts();
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    const prof = await loadUserProfile(data.session);
    await fetchRoleData(prof);
  }, [fetchProducts, loadUserProfile, fetchRoleData]);

  const handleCheckAccountStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const userId = userRes?.user?.id || session?.user?.id;

      if (!userId) {
        notify('error', 'Sesi Tidak Ditemukan', 'Silakan masuk kembali.');
        return;
      }

      const { data: freshData, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, role, status, created_at')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        notify('error', 'Gagal Memeriksa Status', error.message);
        return;
      }

      if (!freshData) {
        notify('warning', 'Profil Belum Ditemukan', 'Silakan hubungi Super Admin.');
        return;
      }

      const freshProfile = freshData as Profile;
      setProfile(freshProfile);

      if (freshProfile.status === 'approved') {
        await Promise.all([fetchRoleData(freshProfile), fetchProducts()]);
        notify(
          'success',
          'Akun Telah Disetujui',
          freshProfile.role === 'client'
            ? 'Mengalihkan ke katalog KANERUU TECHSTORE...'
            : `Selamat datang, mengarahkan ke Dashboard ${freshProfile.role === 'admin' ? 'Admin' : 'Manajer'}...`
        );
      } else if (freshProfile.status === 'pending') {
        notify('info', 'Status masih Pending, belum disetujui Admin');
      } else if (freshProfile.status === 'rejected') {
        notify('error', 'Pendaftaran Ditolak', 'Akun Anda ditolak oleh Administrator.');
      }
    } catch (err) {
      notify(
        'error',
        'Gagal Memeriksa Status',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi Supabase.'
      );
    } finally {
      setCheckingStatus(false);
    }
  }, [session?.user?.id, fetchRoleData, fetchProducts, notify]);

  // Initial session + products load
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      setAuthLoading(true);
      await fetchProducts();
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(data.session);
      const prof = await loadUserProfile(data.session);
      if (!mounted) return;
      await fetchRoleData(prof);
      if (mounted) setAuthLoading(false);
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      const prof = await loadUserProfile(nextSession);
      await fetchRoleData(prof);
      await fetchProducts();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProducts, loadUserProfile, fetchRoleData]);

  // Real-time listener on profiles for the logged-in user (auto-unlocks Pending screen on approval)
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    const profileChannel = supabase
      .channel(`profile_status_${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`,
        },
        async (payload) => {
          const nextRow = payload.new as Profile | undefined;
          if (!nextRow || !nextRow.id) {
            const refreshed = await loadUserProfile(session);
            if (refreshed?.status === 'approved') {
              await Promise.all([fetchRoleData(refreshed), fetchProducts()]);
            }
            return;
          }

          setProfile((prev) => {
            const wasPending = prev?.status !== 'approved';
            if (wasPending && nextRow.status === 'approved') {
              notify(
                'success',
                'Akun Anda Telah Disetujui',
                nextRow.role === 'client'
                  ? 'Mengalihkan ke katalog KANERUU TECHSTORE...'
                  : `Otomatis masuk ke Dashboard ${nextRow.role === 'admin' ? 'Admin' : 'Manajer'}.`
              );
            } else if (nextRow.status === 'rejected' && prev?.status !== 'rejected') {
              notify('error', 'Pendaftaran Ditolak', 'Status akun Anda diubah menjadi Rejected.');
            }
            return nextRow;
          });

          if (nextRow.status === 'approved') {
            await Promise.all([fetchRoleData(nextRow), fetchProducts()]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(profileChannel);
    };
  }, [session, loadUserProfile, fetchRoleData, fetchProducts, notify]);

  // Real-time subscription for support_tickets & orders
  useEffect(() => {
    if (!profile || profile.status !== 'approved') return;

    const channel = supabase
      .channel('kaneruu_techstore_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'support_tickets' },
        () => {
          fetchRoleData(profile);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchRoleData(profile);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, fetchRoleData]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setOrders([]);
    setTickets([]);
    setAllProfiles([]);
    notify('info', 'Berhasil Keluar', 'Anda telah keluar dari akun KANERUU TECHSTORE.');
  };

  // Cart handlers with stock enforcement
  const handleAddToCart = (product: Product, qty = 1) => {
    if (product.stock <= 0) {
      notify('warning', 'Stok Habis', `${product.name} sedang tidak tersedia.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + qty);
        if (nextQty === existing.quantity) {
          notify('warning', 'Batas Stok Tercapai', `Maksimal pembelian ${product.stock} unit.`);
          return prev;
        }
        notify('success', 'Keranjang Diperbarui', `${product.name} (${nextQty} unit).`);
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, product, quantity: nextQty } : item
        );
      }
      const clampedQty = Math.min(product.stock, Math.max(1, qty));
      notify('success', 'Ditambahkan ke Keranjang', `${product.name} (${clampedQty} unit).`);
      return [...prev, { product, quantity: clampedQty }];
    });
  };

  const handleUpdateCartQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const clamped = Math.min(item.product.stock, nextQty);
        return { ...item, quantity: clamped };
      })
    );
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white px-4">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-300">Memuat KANERUU TECHSTORE...</p>
      </div>
    );
  }

  // Block pending or rejected accounts strictly
  if (session && profile && (profile.status === 'pending' || profile.status === 'rejected')) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AccountStatusScreen
          profile={profile}
          checking={checkingStatus}
          onLogout={handleLogout}
          onCheckStatus={handleCheckAccountStatus}
        />
      </>
    );
  }

  const isStaffWorkspace =
    profile &&
    profile.status === 'approved' &&
    (profile.role === 'manager' || profile.role === 'admin');

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {isStaffWorkspace ? (
        <AdminDashboard
          profile={profile}
          products={products}
          orders={orders}
          tickets={tickets}
          profiles={allProfiles}
          loading={dashboardLoading || productsLoading}
          storeWhatsapp={storeWhatsapp}
          onUpdateStoreWhatsapp={handleUpdateStoreWhatsapp}
          onRefresh={refreshAll}
          onLogout={handleLogout}
          onViewInvoice={(order) => {
            if (!isOrderInvoiceAllowed(order)) {
              notify('warning', 'Invoice Belum Tersedia', 'Selesaikan pembayaran terlebih dahulu.');
              return;
            }
            setActiveInvoice(order);
          }}
          notify={notify}
        />
      ) : (
        <>
          <ClientStorefront
            profile={profile}
            userEmail={session?.user?.email || null}
            products={products}
            productsLoading={productsLoading}
            productsError={productsError}
            orders={orders}
            ordersLoading={ordersLoading}
            tickets={tickets}
            ticketsLoading={ticketsLoading}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onRemoveFromCart={handleRemoveFromCart}
            onClearCart={handleClearCart}
            onRefreshData={refreshAll}
            onOpenAuth={(mode = 'login') => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onLogout={handleLogout}
            onViewInvoice={(order) => {
              if (!isOrderInvoiceAllowed(order)) {
                notify('warning', 'Invoice Belum Tersedia', 'Silakan selesaikan pembayaran terlebih dahulu.');
                setActivePaymentOrder(order);
                return;
              }
              setActiveInvoice(order);
            }}
            onPayOrder={(order) => setActivePaymentOrder(order)}
            storeWhatsapp={storeWhatsapp}
            notify={notify}
          />
          <FloatingWhatsApp storeWhatsapp={storeWhatsapp} />
        </>
      )}

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={refreshAll}
        notify={notify}
      />

      <PaymentModal
        order={activePaymentOrder}
        onClose={() => setActivePaymentOrder(null)}
        onPaymentSuccess={async (paidOrder) => {
          setActivePaymentOrder(null);
          await refreshAll();
          setActiveInvoice(paidOrder);
        }}
        notify={notify}
      />

      <InvoiceModal
        order={activeInvoice}
        storeWhatsapp={storeWhatsapp}
        canEditWhatsapp={
          profile?.status === 'approved' &&
          (profile.role === 'admin' || profile.role === 'manager')
        }
        onUpdateStoreWhatsapp={handleUpdateStoreWhatsapp}
        onClose={() => setActiveInvoice(null)}
        notify={notify}
      />
    </>
  );
}
