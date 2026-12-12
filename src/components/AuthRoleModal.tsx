import { useEffect, useState } from 'react';
import { X, ShieldCheck, User, LogOut, Loader2, Building2, CheckCircle2 } from 'lucide-react';
import type { ActiveSession } from '../types/roadReport';

interface AuthRoleModalProps {
  open: boolean;
  session: ActiveSession;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onSelectDemoWarga: () => void;
  onSelectDemoGov: () => void;
  onSignOut: () => Promise<void>;
}

export function AuthRoleModal({
  open,
  session,
  onClose,
  onGoogleLogin,
  onSelectDemoWarga,
  onSelectDemoGov,
  onSignOut,
}: AuthRoleModalProps) {
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleGoogleClick() {
    setLoadingGoogle(true);
    setError(null);
    try {
      await onGoogleLogin();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Jendela login Google ditutup sebelum selesai.');
      } else {
        setError('Gagal masuk dengan Google. Anda tetap dapat menggunakan Akses Cepat Demo di bawah.');
      }
    } finally {
      setLoadingGoogle(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Masuk atau Pilih Peran"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Masuk Akun & Peran</h2>
            <p className="text-xs text-slate-500">Pilih akses sebagai Warga atau Pemerintah (Dinas PU)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog akun"
            className="min-w-[38px] min-h-[38px] rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Active Session Status */}
          {session.role !== 'guest' && (
            <div className="rounded-xl bg-[#F7F8FA] border border-slate-200 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {session.mode === 'firebase' ? 'Terhubung Cloud Firebase' : 'Mode Uji Coba Demo'}
                </p>
                <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                  {session.displayName}
                </p>
                <p className="text-xs text-slate-500">
                  Peran: {session.role === 'pemerintah' ? 'Pemerintah (Dinas PU)' : 'Warga'}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          )}

          {/* Option 1: Real Firebase Google Login */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Akun Permanen (Simpan ke Cloud)
            </p>
            <button
              type="button"
              disabled={loadingGoogle}
              onClick={handleGoogleClick}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loadingGoogle ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>Masuk dengan Google (Firebase)</span>
            </button>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Laporan, dukungan warga, dan pembaruan petugas tersinkronisasi lintas perangkat di Firestore.
            </p>
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {/* Option 2: 1-Click Judge / Demo Roles */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Akses Cepat Demo (Tanpa Login)
            </p>

            <button
              type="button"
              onClick={() => {
                onSelectDemoWarga();
                onClose();
              }}
              className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-[#0F4C81] bg-white hover:bg-slate-50/70 text-left flex items-start gap-3 transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#0F4C81] flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Masuk Demo Warga</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Laporkan foto jalan rusak dengan triase AI, tandai titik peta, dan dukung laporan (+1).
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectDemoGov();
                onClose();
              }}
              className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-emerald-600 bg-white hover:bg-emerald-50/40 text-left flex items-start gap-3 transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Masuk Demo Pemerintah (Dinas PU)</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Kelola antrean prioritas, buat Ringkasan AI, ubah status perbaikan, dan unggah foto selesai.
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
