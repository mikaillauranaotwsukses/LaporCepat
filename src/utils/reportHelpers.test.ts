import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_HISTORY_ITEMS,
  buildGoogleMapsUrl,
  buildWhatsAppUrl,
  clampScore,
  deleteReportFromHistory,
  getPhotoQualityBand,
  normalizeAnalysisResult,
  parseStoredHistory,
  prependReportToHistory,
  toggleReportStatusInHistory,
  validateImageInput,
} from './reportHelpers';
import type { SavedReport } from '../types/report';

function makeSampleReport(id: string): SavedReport {
  return {
    id,
    createdAt: '2026-12-12T08:00:00.000Z',
    locationText: 'Jl. Raya Keputih depan minimarket',
    mapsUrl: 'https://maps.google.com/?q=-7.2912,112.7985',
    notes: 'Lubang cukup dalam tergenang air',
    thumbnailDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    status: 'Belum Dikirim',
    analysis: normalizeAnalysisResult({
      is_valid_issue: true,
      issue_title: 'Jalan Aspal Berlubang Dalam',
      category: 'Infrastruktur Jalan',
      urgency_level: 'Darurat',
      urgency_reason: 'Membahayakan pengendara motor saat tergenang air.',
      is_safety_hazard: true,
      safety_warning: 'Pasang tanda pengaman sementara agar pengendara tidak terperosok.',
      visual_summary: 'Lubang besar pada permukaan aspal tergenang air.',
      photo_quality_score: 88,
      photo_feedback: 'Foto sangat jelas dengan patokan minimarket terlihat.',
      recommended_authorities: [
        {
          agency_name: 'Dinas Pekerjaan Umum Bina Marga',
          channel: 'SP4N-LAPOR!',
          reason: 'Berwenang melakukan perbaikan badan jalan rusak.',
        },
      ],
      additional_checklist: ['Sertakan perkiraan lebar lubang'],
      drafts: {
        whatsapp_rt: 'Assalamualaikum Pak RT...',
        formal_lapor: 'Yth. Dinas PU Bina Marga...',
        social_media: 'Mohon perhatian jalan berlubang di Jl. Raya Keputih #LaporCepat',
      },
    }),
    editedDrafts: {
      whatsapp_rt: 'Assalamualaikum Pak RT...',
      formal_lapor: 'Yth. Dinas PU Bina Marga...',
      social_media: 'Mohon perhatian jalan berlubang di Jl. Raya Keputih #LaporCepat',
    },
    checkedItems: [false],
  };
}

test('buildGoogleMapsUrl formats valid coordinates and rejects invalid ranges', () => {
  assert.equal(
    buildGoogleMapsUrl(-7.29123456, 112.79854321),
    'https://maps.google.com/?q=-7.291235,112.798543',
  );
  assert.throws(() => buildGoogleMapsUrl(95, 112), /rentang/);
  assert.throws(() => buildGoogleMapsUrl(Number.NaN, 112), /tidak valid/);
});

test('buildWhatsAppUrl encodes multiline Indonesian drafts cleanly', () => {
  const url = buildWhatsAppUrl('Halo Pak RT,\nAda kabel menjuntai di https://maps.google.com/?q=-6.2,106.8');
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.ok(url.includes('%0A'));
  assert.ok(url.includes(encodeURIComponent('https://maps.google.com/?q=-6.2,106.8')));
});

test('validateImageInput accepts JPG/PNG/WebP under 10MB and rejects others', () => {
  assert.equal(validateImageInput('image/jpeg', 500_000).valid, true);
  assert.equal(validateImageInput('image/webp', 1_200_000).valid, true);
  assert.equal(validateImageInput('application/pdf', 1000).valid, false);
  assert.equal(validateImageInput('image/png', 15 * 1024 * 1024).valid, false);
});

test('normalizeAnalysisResult clamps score and sanitizes invalid enums', () => {
  const normalized = normalizeAnalysisResult({
    is_valid_issue: true,
    issue_title: 'Kabel Menjuntai',
    category: 'Kategori Tidak Dikenal',
    urgency_level: 'SUPER',
    photo_quality_score: 142,
    recommended_authorities: [{ agency_name: 'PLN 123', channel: 'PLN Mobile', reason: 'Kabel listrik' }],
    additional_checklist: ['Jauhkan warga', ''],
    drafts: { whatsapp_rt: 'WA', formal_lapor: 'Formal', social_media: 'X' },
  });

  assert.equal(normalized.category, 'Lainnya');
  assert.equal(normalized.urgency_level, 'Sedang');
  assert.equal(normalized.photo_quality_score, 100);
  assert.equal(normalized.additional_checklist.length, 1);
  assert.equal(clampScore(-15), 0);
  assert.equal(getPhotoQualityBand(82).tone, 'emerald');
  assert.equal(getPhotoQualityBand(60).tone, 'amber');
  assert.equal(getPhotoQualityBand(30).tone, 'red');
});

test('history store enforces 20-item limit, toggles status, deletes, and parses safely', () => {
  let list: SavedReport[] = [];
  for (let i = 1; i <= 25; i++) {
    list = prependReportToHistory(list, makeSampleReport(`rep-${i}`));
  }
  assert.equal(list.length, MAX_HISTORY_ITEMS);
  assert.equal(list[0].id, 'rep-25');

  const toggled = toggleReportStatusInHistory(list, 'rep-25');
  assert.equal(toggled[0].status, 'Sudah Dilaporkan');
  const toggledBack = toggleReportStatusInHistory(toggled, 'rep-25');
  assert.equal(toggledBack[0].status, 'Belum Dikirim');

  const afterDelete = deleteReportFromHistory(toggled, 'rep-25');
  assert.equal(afterDelete.length, MAX_HISTORY_ITEMS - 1);
  assert.equal(afterDelete.some((item) => item.id === 'rep-25'), false);

  assert.deepEqual(parseStoredHistory('not-json'), []);
  assert.equal(parseStoredHistory(JSON.stringify(afterDelete)).length, MAX_HISTORY_ITEMS - 1);
});
