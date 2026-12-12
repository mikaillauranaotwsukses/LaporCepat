import { useEffect, useRef, useState } from 'react';
import {
  X,
  AlertTriangle,
  ThumbsUp,
  ExternalLink,
  MessageCircle,
  CheckCircle2,
  ShieldCheck,
  Upload,
  Sparkles,
  Loader2,
  Building2,
  Camera,
} from 'lucide-react';
import type { ActiveSession, RoadReport, RoadStatus } from '../types/roadReport';
import {
  buildGoogleMapsUrl,
  buildWhatsAppUrl,
  formatIndonesianTimestamp,
  getPhotoQualityBand,
} from '../utils/reportHelpers';
import { STATUS_ORDER, VALID_STATUSES } from '../utils/roadHelpers';
import { REPAIRED_SAMPLE_PHOTO_URL } from '../data/seedRoadReports';
import { processImageFile } from '../utils/imageProcessor';

interface ReportDetailDrawerProps {
  report: RoadReport | null;
  session: ActiveSession;
  onClose: () => void;
  onUpvote: (report: RoadReport) => void;
  hasUpvoted: boolean;
  isUpvoting: boolean;
  onGovUpdate: (
    report: RoadReport,
    updates: {
      status: RoadStatus;
      govNote: string;
      estimatedFix: string;
      afterPhotoUrl: string;
    },
  ) => Promise<void>;
  onSwitchToDemoGov: () => void;
}

export function ReportDetailDrawer({
  report,
  session,
  onClose,
  onUpvote,
  hasUpvoted,
  isUpvoting,
  onGovUpdate,
  onSwitchToDemoGov,
}: ReportDetailDrawerProps) {
  const [status, setStatus] = useState<RoadStatus>('Dilaporkan');
  const [govNote, setGovNote] = useState('');
  const [estimatedFix, setEstimatedFix] = useState('');
  const [afterPhotoUrl, setAfterPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAfter, setUploadingAfter] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const afterFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!report) return;
    setStatus(report.status);
    setGovNote(report.govNote);
    setEstimatedFix(report.estimatedFix);
    setAfterPhotoUrl(report.afterPhotoUrl);
    setSaveMessage(null);
    setSaveError(null);
  }, [report]);

  useEffect(() => {
    if (!report) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [report, onClose]);

  if (!report) return null;

  const isGov = session.role === 'pemerintah';
  const isDone = report.status === 'Selesai';
  const currentStep = STATUS_ORDER[report.status] ?? 0;
  const qualityBand = getPhotoQualityBand(report.photoQualityScore);
  const mapsUrl = buildGoogleMapsUrl(report.lat, report.lng);
  const waText = `Halo, izin melaporkan kondisi jalan rusak: ${report.title} di ${report.locationName} (Tingkat: ${report.severity}, Status: ${report.status}). Lokasi peta: ${mapsUrl}`;

  async function handleUploadAfterPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAfter(true);
    setSaveError(null);
    try {
      const processed = await processImageFile(file);
      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: processed.imageBase64,
          mimeType: processed.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Gagal mengunggah foto sesudah perbaikan.');
      }
      setAfterPhotoUrl(data.url);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setUploadingAfter(false);
      if (afterFileRef.current) afterFileRef.current.value = '';
    }
  }

  async function handleSaveGov(e: React.FormEvent) {
    e.preventDefault();
    if (!report) return;
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await onGovUpdate(report, {
        status,
        govNote,
        estimatedFix,
        afterPhotoUrl,
      });
      setSaveMessage('Status tindak lanjut berhasil disimpan.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menyimpan pembaruan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail laporan ${report.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
              <span
                className={
                  isDone
                    ? 'text-emerald-700'
                    : report.severity === 'Darurat'
                      ? 'text-red-700'
                      : report.severity === 'Sedang'
                        ? 'text-amber-700'
                        : 'text-[#0F4C81]'
                }
              >
                {report.severity}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-600">{report.damageType}</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500 font-normal">
                {report.source === 'cloud' ? 'Tersimpan Cloud' : 'Data Contoh'}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 leading-snug">{report.title}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail laporan"
            className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Safety Hazard Banner */}
          {report.isSafetyHazard && !isDone && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-red-900">Peringatan Keselamatan Lapangan</p>
                <p className="text-red-800 mt-1 leading-relaxed">
                  {report.safetyWarning ||
                    'Kondisi jalan berisiko membahayakan pengendara. Harap berhati-hati dan hubungi 112 bila terjadi keadaan darurat.'}
                </p>
              </div>
            </div>
          )}

          {/* Before / After Photos */}
          {report.afterPhotoUrl ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1.5">Sebelum Perbaikan</p>
                <img
                  src={report.photoUrl}
                  alt="Kondisi jalan sebelum perbaikan"
                  className="w-full h-44 object-cover rounded-xl border border-slate-200 bg-slate-100"
                />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-700 mb-1.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Sesudah Perbaikan
                </p>
                <img
                  src={report.afterPhotoUrl}
                  alt="Kondisi jalan sesudah perbaikan"
                  className="w-full h-44 object-cover rounded-xl border border-emerald-200 bg-slate-100"
                />
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img
                src={report.photoUrl}
                alt={report.title}
                className="w-full max-h-64 object-cover"
              />
            </div>
          )}

          {/* 4-Step Status Progress */}
          <div className="rounded-xl border border-slate-200 p-4 bg-[#F7F8FA]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Progres Penanganan
              </span>
              {report.estimatedFix && (
                <span className="text-xs font-mono text-slate-700">
                  Target: {report.estimatedFix}
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {VALID_STATUSES.map((step, idx) => {
                const reached = idx <= currentStep;
                const active = idx === currentStep;
                return (
                  <div key={step} className="space-y-1.5">
                    <div
                      className={`h-1.5 rounded-full ${
                        reached
                          ? isDone
                            ? 'bg-emerald-600'
                            : 'bg-[#0F4C81]'
                          : 'bg-slate-200'
                      }`}
                    />
                    <p
                      className={`text-[11px] leading-tight ${
                        active
                          ? 'font-bold text-slate-900'
                          : reached
                            ? 'font-medium text-slate-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {step}
                    </p>
                  </div>
                );
              })}
            </div>
            {report.govNote && (
              <div className="mt-3 pt-3 border-t border-slate-200/80 text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">Catatan Dinas PU: </span>
                {report.govNote}
              </div>
            )}
          </div>

          {/* Description & Location */}
          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Deskripsi Kondisi
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">{report.description}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
              <div className="p-3 rounded-lg border border-slate-200 bg-white">
                <p className="text-slate-400 mb-0.5">Lokasi & Koordinat</p>
                <p className="font-semibold text-slate-900">{report.locationName}</p>
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                  {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
                </p>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-white">
                <p className="text-slate-400 mb-0.5">Instansi Tujuan & Pelapor</p>
                <p className="font-semibold text-slate-900">{report.recommendedAgency}</p>
                <p className="text-slate-500 mt-0.5">
                  {report.reporterName} · {formatIndonesianTimestamp(report.createdAt)}
                </p>
              </div>
            </div>
          </div>

          {/* AI Photo Audit */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[#0F4C81]" />
                Audit Kualitas Bukti Foto AI
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {report.photoQualityScore}/100 · {qualityBand.label}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  qualityBand.tone === 'emerald'
                    ? 'bg-emerald-600'
                    : qualityBand.tone === 'amber'
                      ? 'bg-amber-500'
                      : 'bg-red-600'
                }`}
                style={{ width: `${report.photoQualityScore}%` }}
              />
            </div>
            {report.photoFeedback && (
              <p className="text-xs text-slate-600 leading-relaxed">{report.photoFeedback}</p>
            )}
          </div>

          {/* Action Buttons for Citizens */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!isDone && (
              <button
                type="button"
                disabled={hasUpvoted || isUpvoting}
                onClick={() => onUpvote(report)}
                className={`min-h-[42px] px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer disabled:cursor-default ${
                  hasUpvoted
                    ? 'bg-[#0F4C81]/10 border-[#0F4C81]/30 text-[#0F4C81]'
                    : 'bg-[#0F4C81] border-[#0F4C81] text-white hover:bg-[#0B3A63]'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
                <span>
                  {hasUpvoted
                    ? `Sudah Didukung (${report.upvoteCount})`
                    : `Konfirmasi Rusak +1 (${report.upvoteCount})`}
                </span>
              </button>
            )}

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Buka Google Maps</span>
            </a>

            <a
              href={buildWhatsAppUrl(waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>Bagikan WA</span>
            </a>
          </div>

          {/* Government Follow-Up Panel */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0F4C81]" />
                <h3 className="text-sm font-bold text-slate-900">Tindak Lanjut Dinas PU</h3>
              </div>
              {isGov && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Mode Petugas Aktif
                </span>
              )}
            </div>

            {!isGov ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Perbarui status perbaikan, jadwal tim lapangan, dan foto bukti selesai melalui akun Pemerintah.
                </p>
                <button
                  type="button"
                  onClick={onSwitchToDemoGov}
                  className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Masuk Demo Dinas PU
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveGov} className="space-y-3.5 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status Penanganan
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as RoadStatus)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F4C81]"
                    >
                      {VALID_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Estimasi / Jadwal Selesai
                    </label>
                    <input
                      type="text"
                      value={estimatedFix}
                      onChange={(e) => setEstimatedFix(e.target.value)}
                      placeholder="Contoh: 15 Des 2026"
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan Resmi Lapangan
                  </label>
                  <textarea
                    rows={3}
                    value={govNote}
                    onChange={(e) => setGovNote(e.target.value)}
                    placeholder="Tulis progres survei, pengerjaan tambal sulam, atau informasi ke warga..."
                    className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Foto Bukti Sesudah Perbaikan (Opsional)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={afterFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadAfterPhoto}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingAfter}
                      onClick={() => afterFileRef.current?.click()}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {uploadingAfter ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Unggah Foto Selesai</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAfterPhotoUrl(REPAIRED_SAMPLE_PHOTO_URL)}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-[#0F4C81] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Pakai Foto Contoh Aspal Mulus</span>
                    </button>
                  </div>
                  {afterPhotoUrl && (
                    <div className="mt-2.5 flex items-center gap-3">
                      <img
                        src={afterPhotoUrl}
                        alt="Pratinjau foto sesudah perbaikan"
                        className="w-16 h-12 rounded-md object-cover border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => setAfterPhotoUrl('')}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Hapus foto sesudah
                      </button>
                    </div>
                  )}
                </div>

                {saveError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {saveError}
                  </p>
                )}
                {saveMessage && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {saveMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[44px] rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Tindak Lanjut Dinas PU</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
