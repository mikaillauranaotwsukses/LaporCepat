import { MapPin, Plus, ShieldCheck, User, LogIn, Building2 } from 'lucide-react';
import type { ActiveSession } from '../types/roadReport';

export type ActiveTab = 'peta' | 'dinas';

interface HeaderProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  session: ActiveSession;
  onOpenAuthModal: () => void;
  onOpenComposer: () => void;
  urgentCount: number;
}

export function Header({
  activeTab,
  onChangeTab,
  session,
  onOpenAuthModal,
  onOpenComposer,
  urgentCount,
}: HeaderProps) {
  const isGov = session.role === 'pemerintah';
  const isLoggedIn = session.role !== 'guest';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200/90">
      <div className="max-w-[1440px] mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* Zone 1: Brand Identity */}
        <button
          type="button"
          onClick={() => onChangeTab('peta')}
          className="flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none shrink-0"
        >
          <div className="w-9 h-9 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <div className="leading-tight">
            <span className="block text-[17px] font-bold tracking-tight text-slate-900">
              LaporCepat
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-slate-500">
              Peta Pantau Jalan Rusak
            </span>
          </div>
        </button>

        {/* Zone 2: Desktop View Navigation */}
        <nav aria-label="Navigasi utama" className="hidden md:flex items-center h-full gap-2">
          <button
            type="button"
            onClick={() => onChangeTab('peta')}
            className={`relative h-full px-4 inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'peta'
                ? 'text-[#0F4C81]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Peta Laporan</span>
            {activeTab === 'peta' && (
              <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#0F4C81] rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('dinas')}
            className={`relative h-full px-4 inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'dinas'
                ? 'text-[#0F4C81]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Panel Dinas</span>
            {urgentCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-red-700 bg-red-50 px-1.5 py-0.5 rounded">
                {urgentCount}
              </span>
            )}
            {activeTab === 'dinas' && (
              <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#0F4C81] rounded-full" />
            )}
          </button>
        </nav>

        {/* Zone 3: Primary Action & Role/Auth Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenComposer}
            className="min-h-[42px] px-3 sm:px-4 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" strokeWidth={2.4} />
            <span>Lapor Jalan</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuthModal}
            aria-label={isLoggedIn ? `Akun aktif: ${session.displayName}` : 'Masuk akun Warga atau Pemerintah'}
            className={`min-h-[42px] min-w-[42px] px-2.5 sm:px-3 rounded-lg border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isGov
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100/70'
                : isLoggedIn
                  ? 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isGov ? (
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : isLoggedIn ? (
              <User className="w-4 h-4 text-[#0F4C81] shrink-0" />
            ) : (
              <LogIn className="w-4 h-4 text-slate-500 shrink-0" />
            )}
            <span className="hidden sm:inline max-w-[140px] truncate">
              {isGov
                ? `Dinas · ${session.displayName.split(' ')[0]}`
                : isLoggedIn
                  ? `Warga · ${session.displayName.split(' ')[0]}`
                  : 'Masuk'}
            </span>
          </button>
        </div>
      </div>

      {/* Clean Mobile Secondary Navigation Strip (< md) */}
      <nav
        aria-label="Navigasi seluler"
        className="md:hidden grid grid-cols-2 border-t border-slate-100 bg-white"
      >
        <button
          type="button"
          onClick={() => onChangeTab('peta')}
          className={`relative min-h-[42px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'peta' ? 'text-[#0F4C81]' : 'text-slate-600'
          }`}
        >
          <span>Peta Laporan</span>
          {activeTab === 'peta' && (
            <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#0F4C81] rounded-full" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('dinas')}
          className={`relative min-h-[42px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'dinas' ? 'text-[#0F4C81]' : 'text-slate-600'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Panel Dinas</span>
          {urgentCount > 0 && (
            <span className="font-mono text-[11px] font-semibold text-red-700 bg-red-50 px-1.5 py-0.5 rounded">
              {urgentCount}
            </span>
          )}
          {activeTab === 'dinas' && (
            <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#0F4C81] rounded-full" />
          )}
        </button>
      </nav>
    </header>
  );
}
