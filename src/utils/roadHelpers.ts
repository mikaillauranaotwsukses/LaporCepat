import type {
  RoadAiAnalysis,
  RoadDamageType,
  RoadReport,
  RoadSeverity,
  RoadStatus,
} from '../types/roadReport';
import { clampScore } from './reportHelpers.ts';

export const VALID_SEVERITIES: readonly RoadSeverity[] = ['Ringan', 'Sedang', 'Darurat'];
export const VALID_STATUSES: readonly RoadStatus[] = [
  'Dilaporkan',
  'Diverifikasi',
  'Sedang Diperbaiki',
  'Selesai',
];
export const VALID_DAMAGE_TYPES: readonly RoadDamageType[] = [
  'Jalan Berlubang',
  'Aspal Retak & Bergelombang',
  'Bahu Jalan Ambles',
  'Genangan & Drainase Jalan',
  'Marka / Rambu Rusak',
  'Kerusakan Jalan Lainnya',
];

export const SEVERITY_WEIGHT: Record<RoadSeverity, number> = {
  Darurat: 3,
  Sedang: 2,
  Ringan: 1,
};

export const STATUS_ORDER: Record<RoadStatus, number> = {
  Dilaporkan: 0,
  Diverifikasi: 1,
  'Sedang Diperbaiki': 2,
  Selesai: 3,
};

export function computePriorityScore(report: Pick<RoadReport, 'severity' | 'status' | 'upvoteCount' | 'isSafetyHazard'>): number {
  if (report.status === 'Selesai') return -1;
  const severityPts = SEVERITY_WEIGHT[report.severity] * 30;
  const hazardPts = report.isSafetyHazard ? 25 : 0;
  const upvotePts = Math.min(40, Math.max(0, report.upvoteCount) * 2);
  return severityPts + hazardPts + upvotePts;
}

export function sortReportsByPriority(reports: RoadReport[]): RoadReport[] {
  return [...reports].sort((a, b) => {
    const scoreDiff = computePriorityScore(b) - computePriorityScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function filterRoadReports(
  reports: RoadReport[],
  filters: {
    status: 'Semua' | RoadStatus;
    severity: 'Semua' | RoadSeverity;
    query: string;
  },
): RoadReport[] {
  const q = filters.query.trim().toLowerCase();
  return reports.filter((item) => {
    if (filters.status !== 'Semua' && item.status !== filters.status) return false;
    if (filters.severity !== 'Semua' && item.severity !== filters.severity) return false;
    if (q) {
      const haystack = `${item.title} ${item.locationName} ${item.damageType} ${item.description}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function summarizeRoadMetrics(reports: RoadReport[]) {
  let darurat = 0;
  let dalamPerbaikan = 0;
  let selesai = 0;
  let belumDitangani = 0;

  for (const r of reports) {
    if (r.status === 'Selesai') {
      selesai += 1;
    } else {
      if (r.severity === 'Darurat') darurat += 1;
      if (r.status === 'Sedang Diperbaiki') {
        dalamPerbaikan += 1;
      } else {
        belumDitangani += 1;
      }
    }
  }

  return {
    total: reports.length,
    darurat,
    dalamPerbaikan,
    selesai,
    belumDitangani,
  };
}

export function normalizeRoadAiAnalysis(raw: unknown): RoadAiAnalysis {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSeverity = String(d.severity ?? 'Sedang');
  const severity: RoadSeverity = VALID_SEVERITIES.includes(rawSeverity as RoadSeverity)
    ? (rawSeverity as RoadSeverity)
    : 'Sedang';

  const rawDamageType = String(d.damageType ?? 'Kerusakan Jalan Lainnya');
  const damageType: RoadDamageType = VALID_DAMAGE_TYPES.includes(rawDamageType as RoadDamageType)
    ? (rawDamageType as RoadDamageType)
    : 'Kerusakan Jalan Lainnya';

  return {
    is_valid_issue: Boolean(d.is_valid_issue),
    validation_message: String(d.validation_message ?? '').trim().slice(0, 400),
    title: (String(d.title ?? '').trim() || 'Laporan Kerusakan Jalan').slice(0, 160),
    description: (String(d.description ?? '').trim() || 'Kerusakan permukaan jalan memerlukan pemeriksaan lapangan.').slice(0, 1200),
    damageType,
    severity,
    isSafetyHazard: Boolean(d.isSafetyHazard),
    safetyWarning: String(d.safetyWarning ?? '').trim().slice(0, 400),
    photoQualityScore: clampScore(d.photoQualityScore),
    photoFeedback: String(d.photoFeedback ?? '').trim().slice(0, 350),
    recommendedAgency: (String(d.recommendedAgency ?? '').trim() || 'Dinas Pekerjaan Umum Bina Marga').slice(0, 140),
    whatsappDraft: String(d.whatsappDraft ?? '').trim().slice(0, 800),
  };
}

export function sanitizeRoadReportPayload(input: {
  title: string;
  description: string;
  locationName: string;
  lat: number;
  lng: number;
  photoUrl: string;
  severity: RoadSeverity;
  damageType: string;
  isSafetyHazard: boolean;
  safetyWarning: string;
  photoQualityScore: number;
  photoFeedback: string;
  recommendedAgency: string;
  reporterUid: string;
  reporterName: string;
}) {
  return {
    title: input.title.trim().slice(0, 160) || 'Laporan Jalan Rusak',
    description: input.description.trim().slice(0, 1200) || 'Kerusakan jalan dilaporkan warga.',
    locationName: input.locationName.trim().slice(0, 200) || 'Titik Peta Terpilih',
    lat: Math.max(-90, Math.min(90, Number(input.lat.toFixed(6)))),
    lng: Math.max(-180, Math.min(180, Number(input.lng.toFixed(6)))),
    photoUrl: input.photoUrl.trim().slice(0, 300),
    afterPhotoUrl: '',
    severity: VALID_SEVERITIES.includes(input.severity) ? input.severity : 'Sedang',
    damageType: input.damageType.trim().slice(0, 80) || 'Kerusakan Jalan Lainnya',
    isSafetyHazard: Boolean(input.isSafetyHazard),
    safetyWarning: input.safetyWarning.trim().slice(0, 400),
    photoQualityScore: clampScore(input.photoQualityScore),
    photoFeedback: input.photoFeedback.trim().slice(0, 350),
    recommendedAgency: input.recommendedAgency.trim().slice(0, 140) || 'Dinas PU Bina Marga',
    status: 'Dilaporkan' as RoadStatus,
    govNote: '',
    estimatedFix: '',
    upvoteCount: 1,
    visibility: 'public' as const,
    reporterUid: input.reporterUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'warga-demo',
    reporterName: input.reporterName.trim().slice(0, 100) || 'Warga Pelapor',
  };
}

export function getPinPalette(report: Pick<RoadReport, 'severity' | 'status'>): {
  background: string;
  borderColor: string;
  glyphColor: string;
  label: string;
} {
  if (report.status === 'Selesai') {
    return {
      background: '#059669',
      borderColor: '#065F46',
      glyphColor: '#FFFFFF',
      label: 'Selesai',
    };
  }
  if (report.severity === 'Darurat') {
    return {
      background: '#DC2626',
      borderColor: '#991B1B',
      glyphColor: '#FFFFFF',
      label: 'Darurat',
    };
  }
  if (report.severity === 'Sedang') {
    return {
      background: '#D97706',
      borderColor: '#92400E',
      glyphColor: '#FFFFFF',
      label: 'Sedang',
    };
  }
  return {
    background: '#0F4C81',
    borderColor: '#0B3A63',
    glyphColor: '#FFFFFF',
    label: 'Ringan',
  };
}
