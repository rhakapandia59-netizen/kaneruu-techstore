import React from 'react';
import { MessageCircle } from 'lucide-react';
import { CS_WHATSAPP_NUMBER, normalizeWhatsAppNumber } from '../utils/format';

interface FloatingWhatsAppProps {
  storeWhatsapp: string;
}

export const FloatingWhatsApp: React.FC<FloatingWhatsAppProps> = ({ storeWhatsapp }) => {
  const message = encodeURIComponent(
    'Halo Tim Customer Service KANERUU TECHSTORE, saya ingin bertanya mengenai perangkat IT / status pesanan saya.'
  );
  const targetPhone = normalizeWhatsAppNumber(storeWhatsapp) || CS_WHATSAPP_NUMBER;
  const href = `https://wa.me/${targetPhone}?text=${message}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Hubungi Customer Service via WhatsApp"
      className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all duration-150 whitespace-nowrap"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline">Chat CS WhatsApp</span>
    </a>
  );
};
