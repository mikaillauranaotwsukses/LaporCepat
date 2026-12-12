import type {
  AnalysisResult,
  IssueCategory,
  ReportDrafts,
  ReportStatus,
  SavedReport,
  UrgencyLevel,
} from '../types/report';

export const MAX_HISTORY_ITEMS = 20;
export const HISTORY_STORAGE_KEY = 'laporcepat_history_v1';
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const VALID_CATEGORIES: readonly IssueCategory[] = [
  'Infrastruktur Jalan',
  'Listrik & Penerangan',
  'Kebersihan & Sampah',
  'Drainase & Air',
  'Fasilitas Umum',
  'Keamanan & Bahaya',
  'Lainnya',
];

export const VALID_URGENCIES: readonly UrgencyLevel[] = ['Rendah', 'Sedang', 'Darurat'];

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Koordinat GPS tidak valid.');
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error('Koordinat GPS berada di luar rentang bumi.');
  }
  const fixedLat = Number(lat.toFixed(6));
  const fixedLng = Number(lng.toFixed(6));
  return `https://maps.google.com/?q=${fixedLat},${fixedLng}`;
}

export function buildWhatsAppUrl(message: string): string {
  const cleaned = message.trim();
  return `https://wa.me/?text=${encodeURIComponent(cleaned)}`;
}

export function validateImageInput(mimeType: string, byteSize: number): { valid: boolean; error?: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: 'Format gambar belum didukung. Gunakan file JPG, PNG, atau WebP.',
    };
  }
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    return {
      valid: false,
      error: 'File gambar kosong atau tidak dapat dibaca.',
    };
  }
  if (byteSize > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: 'Ukuran gambar melebihi batas 10 MB. Silakan pilih foto yang lebih kecil.',
    };
  }
  return { valid: true };
}

export function clampScore(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function getPhotoQualityBand(score: number): {
  label: string;
  tone: 'emerald' | 'amber' | 'red';
} {
  const safe = clampScore(score);
  if (safe >= 75) {
    return { label: 'Layak Bukti Lapangan', tone: 'emerald' };
  }
  if (safe >= 50) {
    return { label: 'Cukup, Bisa Ditingkatkan', tone: 'amber' };
  }
  return { label: 'Perlu Foto Lebih Jelas', tone: 'red' };
}

export function normalizeAnalysisResult(raw: unknown): AnalysisResult {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const rawCategory = String(data.category ?? 'Lainnya');
  const category: IssueCategory = VALID_CATEGORIES.includes(rawCategory as IssueCategory)
    ? (rawCategory as IssueCategory)
    : 'Lainnya';

  const rawUrgency = String(data.urgency_level ?? 'Sedang');
  const urgency_level: UrgencyLevel = VALID_URGENCIES.includes(rawUrgency as UrgencyLevel)
    ? (rawUrgency as UrgencyLevel)
    : 'Sedang';

  const authoritiesRaw = Array.isArray(data.recommended_authorities) ? data.recommended_authorities : [];
  const recommended_authorities = authoritiesRaw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 3)
    .map((item) => ({
      agency_name: String(item.agency_name ?? '').trim() || 'Pengurus RT/RW Setempat',
      channel: String(item.channel ?? '').trim() || 'WhatsApp RT/RW',
      reason: String(item.reason ?? '').trim() || 'Koordinasi tindak lanjut awal di tingkat lingkungan.',
    }));

  const checklistRaw = Array.isArray(data.additional_checklist) ? data.additional_checklist : [];
  const additional_checklist = checklistRaw
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .slice(0, 8);

  const draftsRaw = (data.drafts && typeof data.drafts === 'object' ? data.drafts : {}) as Record<string, unknown>;
  const drafts: ReportDrafts = {
    whatsapp_rt: String(draftsRaw.whatsapp_rt ?? '').trim(),
    formal_lapor: String(draftsRaw.formal_lapor ?? '').trim(),
    social_media: String(draftsRaw.social_media ?? '').trim(),
  };

  return {
    is_valid_issue: Boolean(data.is_valid_issue),
    validation_message: String(data.validation_message ?? '').trim(),
    issue_title: String(data.issue_title ?? '').trim() || 'Laporan Kondisi Fasilitas Umum',
    category,
    urgency_level,
    urgency_reason: String(data.urgency_reason ?? '').trim(),
    is_safety_hazard: Boolean(data.is_safety_hazard),
    safety_warning: String(data.safety_warning ?? '').trim(),
    visual_summary: String(data.visual_summary ?? '').trim(),
    photo_quality_score: clampScore(data.photo_quality_score),
    photo_feedback: String(data.photo_feedback ?? '').trim(),
    recommended_authorities,
    additional_checklist,
    drafts,
  };
}

export function prependReportToHistory(history: SavedReport[], newReport: SavedReport): SavedReport[] {
  const filtered = history.filter((item) => item.id !== newReport.id);
  return [newReport, ...filtered].slice(0, MAX_HISTORY_ITEMS);
}

export function toggleReportStatusInHistory(history: SavedReport[], id: string): SavedReport[] {
  return history.map((item) => {
    if (item.id !== id) return item;
    const nextStatus: ReportStatus =
      item.status === 'Sudah Dilaporkan' ? 'Belum Dikirim' : 'Sudah Dilaporkan';
    return { ...item, status: nextStatus };
  });
}

export function deleteReportFromHistory(history: SavedReport[], id: string): SavedReport[] {
  return history.filter((item) => item.id !== id);
}

export function updateReportDraftInHistory(
  history: SavedReport[],
  id: string,
  channel: keyof ReportDrafts,
  value: string,
): SavedReport[] {
  return history.map((item) => {
    if (item.id !== id) return item;
    return {
      ...item,
      editedDrafts: {
        ...item.editedDrafts,
        [channel]: value,
      },
    };
  });
}

export function parseStoredHistory(jsonText: string | null): SavedReport[] {
  if (!jsonText) return [];
  try {
    const parsed = JSON.parse(jsonText);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is SavedReport => Boolean(entry && typeof entry === 'object' && entry.id && entry.analysis))
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function formatIndonesianTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
  return `${formatted} WIB`;
}
