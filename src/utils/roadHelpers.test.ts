import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePriorityScore,
  filterRoadReports,
  getPinPalette,
  normalizeRoadAiAnalysis,
  sanitizeRoadReportPayload,
  sortReportsByPriority,
  summarizeRoadMetrics,
} from './roadHelpers';
import type { RoadReport } from '../types/roadReport';

function makeReport(overrides: Partial<RoadReport> = {}): RoadReport {
  return {
    id: 'rep-1',
    title: 'Lubang Dalam Jl. Keputih',
    description: 'Lubang tergenang air.',
    locationName: 'Jl. Raya Keputih',
    lat: -7.289,
    lng: 112.799,
    photoUrl: '/src/assets/images/demo_jalan_berlubang_1797054928708.jpg',
    afterPhotoUrl: '',
    severity: 'Sedang',
    damageType: 'Jalan Berlubang',
    isSafetyHazard: false,
    safetyWarning: '',
    photoQualityScore: 85,
    photoFeedback: 'Jelas.',
    recommendedAgency: 'Dinas PU Bina Marga',
    status: 'Dilaporkan',
    govNote: '',
    estimatedFix: '',
    upvoteCount: 5,
    visibility: 'public',
    reporterUid: 'user-1',
    reporterName: 'Budi',
    createdAt: '2026-12-12T04:00:00.000Z',
    updatedAt: '2026-12-12T04:00:00.000Z',
    ...overrides,
  };
}

test('sortReportsByPriority puts Darurat+hazard ahead of Sedang and puts Selesai last', () => {
  const done = makeReport({ id: 'done', severity: 'Darurat', status: 'Selesai', upvoteCount: 50 });
  const medium = makeReport({ id: 'med', severity: 'Sedang', upvoteCount: 10 });
  const emergency = makeReport({ id: 'emg', severity: 'Darurat', isSafetyHazard: true, upvoteCount: 8 });

  const sorted = sortReportsByPriority([done, medium, emergency]);
  assert.equal(sorted[0].id, 'emg');
  assert.equal(sorted[1].id, 'med');
  assert.equal(sorted[2].id, 'done');
  assert.equal(computePriorityScore(done), -1);
});

test('filterRoadReports filters by status, severity, and search query', () => {
  const list = [
    makeReport({ id: '1', locationName: 'Jl. Ahmad Yani', severity: 'Darurat', status: 'Dilaporkan' }),
    makeReport({ id: '2', locationName: 'Jl. Merr', severity: 'Sedang', status: 'Selesai' }),
  ];

  assert.equal(filterRoadReports(list, { status: 'Selesai', severity: 'Semua', query: '' }).length, 1);
  assert.equal(filterRoadReports(list, { status: 'Semua', severity: 'Darurat', query: 'ahmad' }).length, 1);
  assert.equal(filterRoadReports(list, { status: 'Semua', severity: 'Ringan', query: '' }).length, 0);
});

test('summarizeRoadMetrics counts active Darurat, Dalam Perbaikan, and Selesai accurately', () => {
  const metrics = summarizeRoadMetrics([
    makeReport({ severity: 'Darurat', status: 'Dilaporkan' }),
    makeReport({ severity: 'Sedang', status: 'Sedang Diperbaiki' }),
    makeReport({ severity: 'Darurat', status: 'Selesai' }),
  ]);
  assert.deepEqual(metrics, {
    total: 3,
    darurat: 1,
    dalamPerbaikan: 1,
    selesai: 1,
    belumDitangani: 1,
  });
});

test('normalizeRoadAiAnalysis clamps score and enforces enum fallbacks', () => {
  const normalized = normalizeRoadAiAnalysis({
    is_valid_issue: true,
    title: 'Aspal Ambles',
    severity: 'UNKNOWN',
    damageType: 'UNKNOWN',
    photoQualityScore: 120,
  });
  assert.equal(normalized.severity, 'Sedang');
  assert.equal(normalized.damageType, 'Kerusakan Jalan Lainnya');
  assert.equal(normalized.photoQualityScore, 100);
});

test('sanitizeRoadReportPayload enforces blueprint string max lengths and coordinate clamping', () => {
  const payload = sanitizeRoadReportPayload({
    title: 'A'.repeat(250),
    description: 'Desc',
    locationName: 'Jl. Test',
    lat: 120,
    lng: -200,
    photoUrl: '/uploads/test.jpg',
    severity: 'Darurat',
    damageType: 'Jalan Berlubang',
    isSafetyHazard: true,
    safetyWarning: 'Hati-hati',
    photoQualityScore: 95,
    photoFeedback: 'Baik',
    recommendedAgency: 'Dinas PU',
    reporterUid: 'uid-123!!',
    reporterName: 'Siti',
  });
  assert.equal(payload.title.length, 160);
  assert.equal(payload.lat, 90);
  assert.equal(payload.lng, -180);
  assert.equal(payload.reporterUid, 'uid-123');
  assert.equal(getPinPalette({ severity: 'Darurat', status: 'Selesai' }).background, '#059669');
  assert.equal(getPinPalette({ severity: 'Darurat', status: 'Dilaporkan' }).background, '#DC2626');
});
