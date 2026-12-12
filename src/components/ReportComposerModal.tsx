import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  X,
  Upload,
  Crosshair,
  Sparkles,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Camera,
  MapPin,
} from 'lucide-react';
import type { ActiveSession, RoadAiAnalysis, SampleRoadPreset } from '../types/roadReport';
import { DEFAULT_MAP_CENTER, SAMPLE_UPLOAD_PRESETS } from '../data/seedRoadReports';
import { processImageFile, processImageFromUrl, type ProcessedImage } from '../utils/imageProcessor';

interface ReportComposerModalProps {
  open: boolean;
  session: ActiveSession;
  mapsApiAvailable: boolean;
  onClose: () => void;
  onPublish: (payload: {
    title: string;
    description: string;
    locationName: string;
    lat: number;
    lng: number;
    photoUrl: string;
    analysis: RoadAiAnalysis;
  }) => Promise<void>;
}

const ANALYSIS_STEPS = [
  'Memeriksa keabsahan foto kerusakan jalan...',
  'Menilai tingkat keparahan & bahaya lalu lintas...',
  'Menyusun draf laporan & rekomendasi instansi...',
];

function PickerMapRecenter({ coords }: { coords: { lat: number; lng: number } }) {
  const map = useMap('composer-picker-map');
  useEffect(() => {
    if (!map) return;
    map.panTo(coords);
  }, [map, coords]);
  return null;
}

export function ReportComposerModal({
  open,
  session,
  mapsApiAvailable,
  onClose,
  onPublish,
}: ReportComposerModalProps) {
  const [image, setImage] = useState<ProcessedImage | null>(null);
  const [reusePhotoUrl, setReusePhotoUrl] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(DEFAULT_MAP_CENTER);
  const [locationName, setLocationName] = useState('');
  const [notes, setNotes] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisStepIdx, setAnalysisStepIdx] = useState(0);
  const [analysis, setAnalysis] = useState<RoadAiAnalysis | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Editable fields after AI analysis
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [publishing, setPublishing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!analyzing) {
      setAnalysisStepIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setAnalysisStepIdx((prev) => (prev + 1) % ANALYSIS_STEPS.length);
    }, 1700);
    return () => window.clearInterval(timer);
  }, [analyzing]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !analyzing && !publishing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, analyzing, publishing, onClose]);

  if (!open) return null;

  function resetDraft() {
    setImage(null);
    setReusePhotoUrl('');
    setAnalysis(null);
    setUploadedPhotoUrl('');
    setDraftTitle('');
    setDraftDescription('');
    setError(null);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAnalysis(null);
    setReusePhotoUrl('');
    try {
      const processed = await processImageFile(file);
      setImage(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca foto.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handlePickPreset(preset: SampleRoadPreset) {
    setError(null);
    setAnalysis(null);
    try {
      const processed = await processImageFromUrl(preset.imageUrl, preset.label);
      setImage(processed);
      setReusePhotoUrl(preset.imageUrl);
      setCoords({ lat: preset.lat, lng: preset.lng });
      setLocationName(preset.locationName);
      setNotes(preset.notes);
      setGpsStatus(`Titik contoh dipilih: ${preset.locationName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat contoh foto.');
    }
  }

  function handleGetGps() {
    if (!navigator.geolocation) {
      setGpsStatus('Browser tidak mendukung GPS. Klik titik langsung pada peta.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus('Koordinat GPS berhasil diambil.');
        setGpsLoading(false);
      },
      () => {
        setGpsStatus('Izin lokasi ditolak. Silakan klik langsung pada peta untuk menentukan titik.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function handleAnalyze() {
    if (!image) {
      setError('Unggah foto jalan rusak atau pilih salah satu contoh di bawah terlebih dahulu.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);

    try {
      const res = await fetch('/api/analyze-road', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: image.imageBase64,
          mimeType: image.mimeType,
          locationName,
          lat: coords.lat,
          lng: coords.lng,
          notes,
          reusePhotoUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menganalisis foto jalan.');
      }
      const result = data.analysis as RoadAiAnalysis;
      setAnalysis(result);
      setUploadedPhotoUrl(data.photoUrl || reusePhotoUrl || '');
      if (result.is_valid_issue) {
        setDraftTitle(result.title);
        setDraftDescription(result.description);
        if (!locationName.trim()) {
          setLocationName(`Titik ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handlePublishSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!analysis || !analysis.is_valid_issue) return;
    setPublishing(true);
    setError(null);
    try {
      await onPublish({
        title: draftTitle.trim() || analysis.title,
        description: draftDescription.trim() || analysis.description,
        locationName: locationName.trim() || `Titik ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
        lat: coords.lat,
        lng: coords.lng,
        photoUrl: uploadedPhotoUrl || reusePhotoUrl || image?.previewDataUrl || '',
        analysis,
      });
      resetDraft();
      setLocationName('');
      setNotes('');
      setGpsStatus(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mempublikasikan laporan.');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Lapor Jalan Rusak Baru"
      onClick={() => {
        if (!analyzing && !publishing) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Laporkan Jalan Rusak</h2>
            <p className="text-xs text-slate-500">
              {session.canWriteCloud
                ? `Masuk sebagai ${session.displayName} — laporan tersimpan permanen ke Cloud`
                : 'Unggah foto & pilih titik peta, AI akan menilainya dalam beberapa detik'}
            </p>
          </div>
          <button
            type="button"
            disabled={analyzing || publishing}
            onClick={onClose}
            aria-label="Tutup form laporan"
            className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Step 1: Photo + Sample Presets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. Foto Kondisi Jalan
                </span>
                {image && (
                  <button
                    type="button"
                    onClick={resetDraft}
                    className="text-xs font-medium text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    Ganti foto
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />

              {image ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={image.previewDataUrl}
                    alt="Pratinjau foto jalan"
                    className="w-full h-48 object-cover"
                  />
                  <div className="px-3 py-2 bg-white border-t border-slate-100 text-xs text-slate-600 truncate">
                    {image.fileName}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-48 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#0F4C81] bg-[#F7F8FA] hover:bg-slate-50 flex flex-col items-center justify-center p-4 text-center transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#0F4C81] mb-2.5">
                    <Camera className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-semibold text-slate-800">
                    Ambil atau Unggah Foto Jalan
                  </span>
                  <span className="text-xs text-slate-500 mt-1">JPG, PNG, atau WebP (maks 10 MB)</span>
                </button>
              )}

              {/* Quick Sample Presets for Demo */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Atau uji cepat dengan foto contoh:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_UPLOAD_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePickPreset(preset)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:border-[#0F4C81] hover:text-[#0F4C81] text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 2: Map Pin Picker & Location Details */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Titik Lokasi di Peta
                </span>
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={handleGetGps}
                  className="text-xs font-semibold text-[#0F4C81] hover:text-[#0B3A63] inline-flex items-center gap-1 cursor-pointer"
                >
                  {gpsLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="w-3.5 h-3.5" />
                  )}
                  <span>Gunakan GPS</span>
                </button>
              </div>

              <div className="h-44 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
                {mapsApiAvailable ? (
                  <GoogleMap
                    id="composer-picker-map"
                    mapId="DEMO_MAP_ID"
                    defaultCenter={coords}
                    defaultZoom={14}
                    gestureHandling="greedy"
                    disableDefaultUI={true}
                    zoomControl={true}
                    clickableIcons={false}
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    onClick={(ev) => {
                      const latLng = ev.detail.latLng;
                      if (latLng) {
                        setCoords({
                          lat: Number(latLng.lat.toFixed(6)),
                          lng: Number(latLng.lng.toFixed(6)),
                        });
                        setGpsStatus('Titik lokasi diperbarui dari klik peta.');
                      }
                    }}
                    className="w-full h-full"
                  >
                    <PickerMapRecenter coords={coords} />
                    <AdvancedMarker position={coords} title="Titik kerusakan jalan">
                      <Pin background="#DC2626" borderColor="#991B1B" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  </GoogleMap>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                    <MapPin className="w-4 h-4 mr-1.5" />
                    Koordinat: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                  </div>
                )}
              </div>

              <p className="text-[11px] font-mono text-slate-500 flex items-center justify-between gap-2">
                <span>
                  {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </span>
                <span className="font-sans text-slate-400">
                  {gpsStatus || 'Klik peta untuk memindahkan pin'}
                </span>
              </p>

              <div className="space-y-2">
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="Nama jalan / patokan (mis. Jl. Raya Keputih depan minimarket)"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C81]"
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan tambahan opsional (mis. rawan saat malam/hujan)"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>
          </div>

          {/* Analyze Trigger */}
          {!analysis && (
            <div className="pt-1">
              <button
                type="button"
                disabled={analyzing || !image}
                onClick={handleAnalyze}
                className="w-full min-h-[46px] rounded-xl bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{ANALYSIS_STEPS[analysisStepIdx]}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analisis Foto Jalan dengan AI</span>
                  </>
                )}
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Invalid Photo Rejection */}
          {analysis && !analysis.is_valid_issue && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Foto belum terdeteksi sebagai kerusakan jalan</span>
              </div>
              <p className="text-sm text-amber-900/90 leading-relaxed">
                {analysis.validation_message ||
                  'Pastikan foto memperlihatkan permukaan jalan, lubang, aspal retak, atau bahu jalan bermasalah dengan jelas.'}
              </p>
              <button
                type="button"
                onClick={resetDraft}
                className="min-h-[38px] px-3.5 rounded-lg bg-amber-900 text-white text-xs font-semibold cursor-pointer"
              >
                Unggah Foto Lain
              </button>
            </div>
          )}

          {/* Valid AI Triage Preview + Publish Form */}
          {analysis && analysis.is_valid_issue && (
            <form
              onSubmit={handlePublishSubmit}
              className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2 text-emerald-800 text-sm font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Hasil Triase AI Siap Dipublikasikan</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span
                    className={
                      analysis.severity === 'Darurat'
                        ? 'text-red-700'
                        : analysis.severity === 'Sedang'
                          ? 'text-amber-700'
                          : 'text-[#0F4C81]'
                    }
                  >
                    Tingkat: {analysis.severity}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-700">
                    Skor Foto {analysis.photoQualityScore}/100
                  </span>
                </div>
              </div>

              {analysis.isSafetyHazard && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{analysis.safetyWarning}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Laporan (dapat disunting)
                  </label>
                  <input
                    type="text"
                    required
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deskripsi Kondisi Lapangan
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={draftDescription}
                    onChange={(e) => setDraftDescription(e.target.value)}
                    className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Rekomendasi Instansi:</span>{' '}
                  {analysis.recommendedAgency} ·{' '}
                  <span className="font-semibold text-slate-800">Audit Foto:</span>{' '}
                  {analysis.photoFeedback}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => setAnalysis(null)}
                  className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Analisis Ulang
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="min-h-[44px] px-5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {publishing && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Publikasikan Pin ke Peta</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
