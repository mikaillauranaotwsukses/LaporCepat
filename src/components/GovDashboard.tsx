import { useState } from 'react';
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  ThumbsUp,
  ArrowRight,
  Building2,
  ShieldCheck,
  Database,
  CheckCircle2,
} from 'lucide-react';
import type { ActiveSession, GovExecutiveBrief, RoadReport } from '../types/roadReport';
import { computePriorityScore, sortReportsByPriority } from '../utils/roadHelpers';

interface GovDashboardProps {
  reports: RoadReport[];
  session: ActiveSession;
  metrics: {
    total: number;
    darurat: number;
    dalamPerbaikan: number;
    selesai: number;
    belumDitangani: number;
  };
  onOpenDetail: (report: RoadReport) => void;
  onSwitchToDemoGov: () => void;
  onOpenAuthModal: () => void;
  onSeedCloudSamples?: () => Promise<number>;
}

export function GovDashboard({
  reports,
  session,
  metrics,
  onOpenDetail,
  onSwitchToDemoGov,
  onOpenAuthModal,
  onSeedCloudSamples,
}: GovDashboardProps) {
  const [brief, setBrief] = useState<GovExecutiveBrief | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);

  const isGov = session.role === 'pemerintah';
  const sortedReports = sortReportsByPriority(reports);
  const activeReports = sortedReports.filter((r) => r.status !== 'Selesai');

  async function handleGenerateBrief() {
    if (activeReports.length === 0) {
      setBriefError('Semua laporan saat ini sudah berstatus Selesai.');
      return;
    }
    setLoadingBrief(true);
    setBriefError(null);
    try {
      const res = await fetch('/api/gov-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reports: activeReports.map((r) => ({
            title: r.title,
            locationName: r.locationName,
            severity: r.severity,
            status: r.status,
            damageType: r.damageType,
            upvoteCount: r.upvoteCount,
            isSafetyHazard: r.isSafetyHazard,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.brief) {
        throw new Error(data.error || 'Gagal menyusun ringkasan prioritas AI.');
      }
      setBrief(data.brief as GovExecutiveBrief);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.');
    } finally {
      setLoadingBrief(false);
    }
  }

  async function handleSeedCloud() {
    if (!onSeedCloudSamples) return;
    setSeeding(true);
    setSeedNotice(null);
    try {
      const count = await onSeedCloudSamples();
      setSeedNotice(
        count > 0
          ? `${count} laporan contoh berhasil disimpan ke Firestore Cloud.`
          : 'Database Firestore sudah memiliki data laporan.',
      );
    } catch (err) {
      setSeedNotice(err instanceof Error ? err.message : 'Gagal menyalin data contoh.');
    } finally {
      setSeeding(false);
    }
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F4C81] mb-1">
            <Building2 className="w-4 h-4" />
            <span>Dinas Pekerjaan Umum & Bina Marga</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Panel Prioritas Perbaikan Jalan
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Antrean diurutkan otomatis berdasarkan risiko keselamatan, tingkat keparahan AI, dan dukungan warga.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {session.mode === 'firebase' && isGov && onSeedCloudSamples && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedCloud}
              className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
              <span>Isi Data Awal Cloud</span>
            </button>
          )}
          <button
            type="button"
            disabled={loadingBrief || activeReports.length === 0}
            onClick={handleGenerateBrief}
            className="min-h-[44px] px-4 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {loadingBrief ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Buat Ringkasan Prioritas AI</span>
          </button>
        </div>
      </div>

      {/* Role Activation Notice (only when not logged in as Gov) */}
      {!isGov && (
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Mode Baca Saja — Aktifkan Peran Pemerintah untuk Menindaklanjuti
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Anda dapat melihat antrean prioritas dan mencoba Ringkasan AI. Masuk sebagai Dinas PU untuk mengubah status dan mengunggah foto selesai.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToDemoGov}
              className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Masuk Demo Pemerintah
            </button>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Masuk Google
            </button>
          </div>
        </div>
      )}

      {seedNotice && (
        <div className="rounded-lg bg-slate-100 border border-slate-200 px-4 py-2.5 text-xs text-slate-700">
          {seedNotice}
        </div>
      )}

      {/* Clean KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Perlu Verifikasi / Antre</p>
          <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {metrics.belumDitangani}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-red-700">Prioritas Darurat</p>
          <p className="text-2xl font-bold font-mono text-red-700 tabular-nums mt-1">
            {metrics.darurat}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-amber-700">Sedang Diperbaiki</p>
          <p className="text-2xl font-bold font-mono text-amber-700 tabular-nums mt-1">
            {metrics.dalamPerbaikan}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-emerald-700">Selesai Ditangani</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
            {metrics.selesai}
          </p>
        </div>
      </div>

      {/* Gemini Executive Dispatch Brief */}
      {briefError && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
          <span>{briefError}</span>
        </div>
      )}

      {brief && (
        <section className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0F4C81]" />
              <h2 className="text-base font-bold text-slate-900">
                Ringkasan Prioritas Penugasan Lapangan (AI)
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {activeReports.length} laporan aktif dianalisis
            </span>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{brief.executiveSummary}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {brief.topPriorities.slice(0, 3).map((item, idx) => (
              <div
                key={`${item.locationTitle}-${idx}`}
                className="rounded-lg border border-slate-200 bg-[#F7F8FA] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-mono font-bold text-[#0F4C81]">
                  <span>PRIORITAS #{idx + 1}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 leading-snug">
                  {item.locationTitle}
                </h3>
                <p className="text-xs text-slate-700 leading-relaxed">{item.actionRecommendation}</p>
                <p className="text-[11px] font-medium text-red-700 pt-1">{item.urgencyNote}</p>
              </div>
            ))}
          </div>

          {brief.crewDispatchTip && (
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Saran Mobilisasi Tim: </span>
              {brief.crewDispatchTip}
            </div>
          )}
        </section>
      )}

      {/* Priority Queue List */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Antrean Laporan Warga</h2>
          <span className="text-xs text-slate-500">Urutan skor prioritas tertinggi</span>
        </div>

        <div className="divide-y divide-slate-100">
          {sortedReports.map((report) => {
            const score = computePriorityScore(report);
            const isDone = report.status === 'Selesai';
            return (
              <div
                key={report.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <img
                  src={isDone && report.afterPhotoUrl ? report.afterPhotoUrl : report.photoUrl}
                  alt={report.title}
                  className="w-full sm:w-20 h-36 sm:h-16 object-cover rounded-lg bg-slate-100 shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold mb-1">
                    <span
                      className={
                        isDone
                          ? 'text-emerald-700 inline-flex items-center gap-1'
                          : report.severity === 'Darurat'
                            ? 'text-red-700'
                            : report.severity === 'Sedang'
                              ? 'text-amber-700'
                              : 'text-[#0F4C81]'
                      }
                    >
                      {isDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {report.severity}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-700">{report.status}</span>
                    {!isDone && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500">Skor {score}</span>
                      </>
                    )}
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-slate-500 inline-flex items-center gap-1">
                      <ThumbsUp className="w-3 h-3" />
                      {report.upvoteCount}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 truncate">{report.title}</h3>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {report.locationName}
                    {report.estimatedFix ? ` · Target: ${report.estimatedFix}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDetail(report)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0F4C81] hover:text-[#0F4C81] text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>{isGov ? 'Tindak Lanjut' : 'Lihat Detail'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
