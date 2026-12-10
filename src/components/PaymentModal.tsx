import React, { useState, useMemo } from 'react';
import {
  X,
  QrCode,
  Building2,
  Banknote,
  Copy,
  Check,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { Order, ToastType } from '../types/database';
import { formatIDR } from '../utils/format';
import { supabase } from '../lib/supabase';

interface PaymentModalProps {
  order: Order | null;
  onClose: () => void;
  onPaymentSuccess: (paidOrder: Order) => Promise<void> | void;
  notify: (type: ToastType, title: string, message?: string) => void;
}

const QrisCodeSvg: React.FC<{ seed: string }> = ({ seed }) => {
  const size = 25;
  const cells = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const isFinder = (r: number, c: number) => {
      const inTopLeft = r < 7 && c < 7;
      const inTopRight = r < 7 && c >= size - 7;
      const inBottomLeft = r >= size - 7 && c < 7;
      return inTopLeft || inTopRight || inBottomLeft;
    };

    const finderVal = (r: number, c: number) => {
      const lr = r < 7 ? r : r - (size - 7);
      const lc = c < 7 ? c : c - (size - 7);
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };

    const grid: boolean[][] = [];
    for (let r = 0; r < size; r += 1) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c += 1) {
        if (isFinder(r, c)) {
          row.push(finderVal(r, c));
        } else if (
          (r === 7 && c < 8) ||
          (c === 7 && r < 8) ||
          (r === 7 && c >= size - 8) ||
          (c === size - 8 && r < 8) ||
          (r === size - 8 && c < 8) ||
          (c === 7 && r >= size - 8)
        ) {
          row.push(false);
        } else if (r >= 9 && r <= 15 && c >= 9 && c <= 15) {
          // Center reserve for QRIS label
          row.push(false);
        } else {
          hash ^= (r * 31 + c * 17) & 0xff;
          hash = Math.imul(hash, 16777619);
          row.push((hash >>> 0) % 2 === 0);
        }
      }
      grid.push(row);
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-52 h-52 bg-white p-2 rounded-lg border border-slate-200"
      role="img"
      aria-label={`QR Code QRIS untuk ${seed}`}
    >
      <rect width={size} height={size} fill="#ffffff" />
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width={0.96}
              height={0.96}
              fill="#0f172a"
            />
          ) : null
        )
      )}
      <rect x={9.2} y={10.4} width={6.6} height={4.2} rx={0.6} fill="#0f172a" />
      <text
        x={12.5}
        y={13.2}
        textAnchor="middle"
        fill="#ffffff"
        fontSize="2.1"
        fontWeight="700"
        fontFamily="monospace"
      >
        QRIS
      </text>
    </svg>
  );
};

export const PaymentModal: React.FC<PaymentModalProps> = ({
  order,
  onClose,
  onPaymentSuccess,
  notify,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  if (!order) return null;

  const methodUpper = (order.payment_method || '').toUpperCase();
  const isQris = methodUpper.includes('QRIS');
  const isCod = methodUpper.includes('COD');
  const isMandiri = methodUpper.includes('MANDIRI');
  const bankTitle = isMandiri ? 'Bank Mandiri' : 'BCA (Bank Central Asia)';
  const accountNumber = 'XXXXXXXXXXX';

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedAccount(true);
      notify('success', 'Nomor Rekening Disalin', `${accountNumber} siap ditempel.`);
      setTimeout(() => setCopiedAccount(false), 2500);
    } catch {
      notify('info', 'Salin Manual', `Nomor rekening: ${accountNumber}`);
    }
  };

  const handleConfirmPayment = async () => {
    setConfirming(true);
    try {
      const { data: updated, error } = await supabase
        .from('orders')
        .update({ status: 'Paid' })
        .eq('id', order.id)
        .select('*, order_items(*)')
        .single();

      if (error) throw error;

      const paidOrder: Order = {
        ...(updated as Order),
        order_items: (updated as Order)?.order_items || order.order_items || [],
        status: 'Paid',
      };

      notify(
        'success',
        'Pembayaran Sukses',
        `Pembayaran untuk ${order.invoice_number} terkonfirmasi. Membuka Invoice resmi.`
      );
      await onPaymentSuccess(paidOrder);
    } catch (err) {
      notify(
        'error',
        'Konfirmasi Pembayaran Gagal',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memperbarui status pembayaran.'
      );
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" />
            <div>
              <h2 id="payment-modal-title" className="text-base font-semibold">
                Instruksi Pembayaran
              </h2>
              <p className="text-xs font-mono text-slate-400">{order.invoice_number}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pembayaran"
            className="text-slate-400 hover:text-white p-1 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Amount Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Tagihan Pembayaran</p>
              <p className="text-2xl font-mono font-bold text-blue-700 tabular-nums mt-0.5">
                {formatIDR(order.total_amount)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Metode Dipilih</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">
                {order.payment_method}
              </p>
            </div>
          </div>

          {/* QRIS Instructions */}
          {isQris && (
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col items-center text-center space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <QrCode className="w-4 h-4 text-blue-600" />
                <span>Scan QRIS — KANERUU TECHSTORE</span>
              </div>

              <QrisCodeSvg seed={`${order.invoice_number}-${order.total_amount}`} />

              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  Merchant: KANERUU TECHSTORE
                </p>
                <p className="text-xs text-slate-600">
                  Pindai kode QR di atas menggunakan aplikasi e-wallet atau mobile banking Anda sebesar{' '}
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatIDR(order.total_amount)}
                  </span>
                  .
                </p>
              </div>
            </div>
          )}

          {/* Bank Transfer Instructions */}
          {!isQris && !isCod && (
            <div className="border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>Detail Rekening Tujuan Transfer</span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4 pb-2.5 border-b border-slate-100">
                  <span className="text-xs text-slate-500">Bank Tujuan</span>
                  <span className="font-semibold text-slate-900">{bankTitle}</span>
                </div>

                <div className="flex items-center justify-between gap-4 pb-2.5 border-b border-slate-100">
                  <span className="text-xs text-slate-500">Nomor Rekening</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 tracking-wide">
                      {accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md transition-colors"
                    >
                      {copiedAccount ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedAccount ? 'Disalin' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pb-2.5 border-b border-slate-100">
                  <span className="text-xs text-slate-500">Atas Nama</span>
                  <span className="font-semibold text-slate-900">Rhaka Pandia Anwar</span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500">Total Transfer</span>
                  <span className="font-mono font-bold text-blue-700 tabular-nums">
                    {formatIDR(order.total_amount)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* COD Instructions */}
          {isCod && (
            <div className="border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Banknote className="w-4 h-4 text-blue-600" />
                <span>Pembayaran Tunai di Tempat (COD)</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Siapkan pembayaran tunai sebesar{' '}
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatIDR(order.total_amount)}
                </span>{' '}
                untuk dibayarkan langsung kepada kurir saat perangkat tiba di alamat:
              </p>
              <p className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3">
                {order.shipping_address}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={confirming}
              onClick={handleConfirmPayment}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {confirming
                  ? 'Memverifikasi Pembayaran...'
                  : !isQris && !isCod
                  ? 'Saya Sudah Transfer (Konfirmasi Pembayaran)'
                  : 'Saya Sudah Bayar (Konfirmasi Pembayaran)'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
            >
              Bayar Nanti (Lihat di Riwayat Pesanan)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
