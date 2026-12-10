import React, { useState, useEffect, useRef } from 'react';
import { Printer, MessageCircle, X, Building2, CheckCircle2, Lock, Check } from 'lucide-react';
import { Order, ToastType } from '../types/database';
import {
  DEFAULT_STORE_WHATSAPP,
  buildWhatsAppInvoiceUrl,
  formatDateID,
  formatIDR,
} from '../utils/format';

interface InvoiceModalProps {
  order: Order | null;
  storeWhatsapp: string;
  canEditWhatsapp?: boolean;
  onUpdateStoreWhatsapp?: (nextNumber: string) => boolean;
  onClose: () => void;
  notify?: (type: ToastType, title: string, message?: string) => void;
}

export function isOrderInvoiceAllowed(order: Order | null): boolean {
  if (!order) return false;
  return (
    order.status === 'Paid' ||
    order.status === 'Processing' ||
    order.status === 'Completed'
  );
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  storeWhatsapp,
  canEditWhatsapp = false,
  onUpdateStoreWhatsapp,
  onClose,
  notify,
}) => {
  const [waNumber, setWaNumber] = useState(storeWhatsapp || DEFAULT_STORE_WHATSAPP);
  const invoiceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWaNumber(storeWhatsapp || DEFAULT_STORE_WHATSAPP);
  }, [order, storeWhatsapp]);

  if (!order || !isOrderInvoiceAllowed(order)) return null;

  const items = order.order_items || [];
  const effectivePhone = canEditWhatsapp ? waNumber : storeWhatsapp || DEFAULT_STORE_WHATSAPP;
  const waHref = buildWhatsAppInvoiceUrl(order, effectivePhone);
  const canPrintInvoice = isOrderInvoiceAllowed(order);
  const hasUnsavedWa = canEditWhatsapp && waNumber.trim() !== (storeWhatsapp || '').trim();

  const handleSaveWaFromModal = () => {
    if (!canEditWhatsapp || !onUpdateStoreWhatsapp) return;
    onUpdateStoreWhatsapp(waNumber);
  };

  const handlePrint = () => {
    if (!canPrintInvoice) return;
    const invoiceEl = invoiceRef.current;
    if (!invoiceEl) return;

    const printWindow = window.open('', '_blank', 'width=960,height=800');
    if (!printWindow) {
      notify?.(
        'warning',
        'Popup Print Diblokir',
        'Izinkan popup browser untuk mencetak atau menyimpan Invoice sebagai PDF.'
      );
      try {
        window.print();
      } catch {
        // Ignore if blocked in sandboxed iframe
      }
      return;
    }

    const styleTags = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style')
    )
      .map((node) => node.outerHTML)
      .join('\n');

    const htmlContent = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Invoice ${order.invoice_number} — KANERUU TECHSTORE</title>
    ${styleTags}
    <style>
      @page { size: A4; margin: 14mm; }
      html, body {
        background: #ffffff !important;
        color: #0f172a !important;
        margin: 0;
        padding: 0;
      }
      body {
        padding: 24px;
      }
      #printable-invoice {
        position: static !important;
        visibility: visible !important;
        max-width: 820px;
        margin: 0 auto;
        box-shadow: none !important;
      }
      @media print {
        body { padding: 0; }
      }
    </style>
  </head>
  <body>
    ${invoiceEl.outerHTML}
  </body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();

    let hasPrinted = false;
    const triggerPrint = () => {
      if (hasPrinted) return;
      hasPrinted = true;
      try {
        printWindow.focus();
        printWindow.print();
      } catch {
        notify?.('warning', 'Gagal Memulai Print', 'Silakan coba izinkan popup browser.');
      }
    };

    printWindow.onload = () => {
      setTimeout(triggerPrint, 250);
    };
    setTimeout(triggerPrint, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
    >
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden my-auto">
        {/* Action Bar — Strictly 1 Green WA Button + 1 Blue Print/Save PDF Button */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
          <div>
            <h2 id="invoice-modal-title" className="text-base font-semibold">
              Pratinjau Invoice Resmi
            </h2>
            <p className="text-xs text-slate-400 font-mono">{order.invoice_number}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              {!canEditWhatsapp && (
                <Lock
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                  aria-hidden="true"
                />
              )}
              <input
                type="tel"
                value={effectivePhone}
                disabled={!canEditWhatsapp}
                readOnly={!canEditWhatsapp}
                onChange={(e) => {
                  if (canEditWhatsapp) {
                    setWaNumber(e.target.value);
                  }
                }}
                title={
                  canEditWhatsapp
                    ? 'Edit Nomor WhatsApp Resmi Toko / Tujuan'
                    : 'Nomor WhatsApp Resmi Toko (dikunci untuk Client)'
                }
                aria-label="Nomor WhatsApp tujuan"
                className={`py-1.5 text-xs border rounded-lg font-mono w-40 transition-colors ${
                  canEditWhatsapp
                    ? 'px-3 bg-slate-800 border-slate-600 text-white focus:outline-none focus:ring-2 focus:ring-blue-500'
                    : 'pl-8 pr-3 bg-slate-800/60 border-slate-700 text-slate-300 cursor-not-allowed opacity-90'
                }`}
              />
            </div>

            {hasUnsavedWa && onUpdateStoreWhatsapp && (
              <button
                type="button"
                onClick={handleSaveWaFromModal}
                title="Simpan sebagai Nomor WhatsApp Resmi Toko"
                className="inline-flex items-center gap-1 px-2.5 py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan</span>
              </button>
            )}

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Kirim WhatsApp</span>
            </a>
            <button
              type="button"
              disabled={!canPrintInvoice}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-600 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup invoice"
              className="p-2 text-slate-400 hover:text-white rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Area */}
        <div
          id="printable-invoice"
          ref={invoiceRef}
          className="p-6 sm:p-10 bg-white text-slate-900"
        >
          {/* Store Letterhead */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b-2 border-slate-900">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <h3 className="text-xl font-bold tracking-tight text-slate-900">
                  KANERUU TECHSTORE
                </h3>
                <p className="text-sm font-medium text-blue-700">
                  KANERUU TECHSTORE - Solusi Perangkat IT &amp; Jaringan
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Gedung Cyber Technopark Lt. 4, Jakarta Selatan · support@kaneruu-tech.id
                </p>
              </div>
            </div>

            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Invoice Penjualan
              </p>
              <p className="text-lg font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                {order.invoice_number}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Tanggal: {formatDateID(order.created_at)}
              </p>
            </div>
          </div>

          {/* Buyer & Payment Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-200 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Ditagihkan Kepada
              </p>
              <p className="font-semibold text-slate-900">{order.customer_name}</p>
              <p className="text-xs font-mono text-slate-600 mt-1">
                WhatsApp: {order.customer_whatsapp}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {order.shipping_address}
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Informasi Pembayaran
              </p>
              <div className="inline-flex sm:justify-end items-center gap-1.5 mb-1.5 text-emerald-700 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>LUNAS / PEMBAYARAN SUKSES</span>
              </div>
              <p className="text-xs text-slate-700">
                Metode: <span className="font-semibold">{order.payment_method}</span>
              </p>
              <p className="text-xs text-slate-500 mt-1">
                PPN 11% telah diperhitungkan sesuai ketentuan pajak berlaku.
              </p>
            </div>
          </div>

          {/* Items Table */}
          <div className="py-6">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">No</th>
                    <th className="py-2.5 pr-4">Nama Perangkat</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4 text-right">Harga Satuan</th>
                    <th className="py-2.5 pl-4 text-right">Total Harga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {items.length > 0 ? (
                    items.map((item, idx) => (
                      <tr key={item.id || `${item.product_id}-${idx}`}>
                        <td className="py-3 pr-4 text-xs text-slate-500 font-mono tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {item.product_name}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {item.quantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatIDR(item.unit_price)}
                        </td>
                        <td className="py-3 pl-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatIDR(item.total_price)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-xs text-slate-500">
                        Rincian item pesanan tidak tersedia.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals Summary */}
          <div className="flex justify-end pt-4 border-t border-slate-200">
            <div className="w-full sm:w-80 space-y-2 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatIDR(order.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>PPN (11%)</span>
                <span className="font-mono tabular-nums">{formatIDR(order.tax)}</span>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-900 text-base font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums text-blue-700">
                  {formatIDR(order.total_amount)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Note */}
          <div className="mt-10 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>Dokumen ini adalah bukti transaksi resmi yang diterbitkan oleh KANERUU TECHSTORE.</p>
            <p className="font-mono">Terima kasih atas kepercayaan Anda.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
