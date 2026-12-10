import React from 'react';
import { Clock, ShieldAlert, LogOut, RefreshCw } from 'lucide-react';
import { Profile } from '../types/database';

interface AccountStatusScreenProps {
  profile: Profile;
  checking?: boolean;
  onLogout: () => Promise<void>;
  onCheckStatus: () => Promise<void>;
}

export const AccountStatusScreen: React.FC<AccountStatusScreenProps> = ({
  profile,
  checking = false,
  onLogout,
  onCheckStatus,
}) => {
  const isRejected = profile.status === 'rejected';

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-8 shadow-2xl text-center">
        <div
          className={`w-14 h-14 mx-auto mb-5 rounded-xl flex items-center justify-center ${
            isRejected ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
          }`}
        >
          {isRejected ? <ShieldAlert className="w-7 h-7" /> : <Clock className="w-7 h-7" />}
        </div>

        <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase mb-2">
          KANERUU TECHSTORE · Verifikasi Akun
        </p>

        <h1 className="text-2xl font-bold text-slate-900 mb-3 text-balance">
          {isRejected ? 'Pendaftaran Akun Ditolak' : 'Menunggu Persetujuan Admin'}
        </h1>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          {isRejected
            ? 'Mohon maaf, pendaftaran akun Anda telah ditolak oleh Administrator KANERUU TECHSTORE. Silakan hubungi Super Admin apabila ini merupakan kekeliruan.'
            : 'Akun Anda berstatus Menunggu Persetujuan Admin. Silakan hubungi Super Admin untuk aktivasi'}
        </p>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-6 text-left text-xs text-slate-700 space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500">Nama Lengkap</span>
            <span className="font-semibold text-slate-900">{profile.full_name || '-'}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500">Role Diajukan</span>
            <span className="font-mono font-semibold text-slate-900 uppercase">{profile.role}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500">No. WhatsApp</span>
            <span className="font-mono text-slate-900">{profile.phone || '-'}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500">Status Saat Ini</span>
            <span
              className={`font-semibold uppercase ${
                isRejected ? 'text-red-700' : 'text-amber-700'
              }`}
            >
              {profile.status}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {!isRejected && (
            <button
              type="button"
              disabled={checking}
              onClick={onCheckStatus}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-100 disabled:text-slate-400 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Memeriksa Status...' : 'Cek Status Terbaru'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
};
