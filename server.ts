import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { validateImageInput } from './src/utils/reportHelpers.ts';
import { normalizeRoadAiAnalysis } from './src/utils/roadHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Compact server-side photo store so Firestore documents never store base64 blobs
const MAX_CACHED_UPLOADS = 120;
const uploadedImages = new Map<string, { buffer: Buffer; mimeType: string }>();

function storeUploadedPhoto(base64Data: string, mimeType: string): string {
  const buffer = Buffer.from(base64Data, 'base64');
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const fileId = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;

  if (uploadedImages.size >= MAX_CACHED_UPLOADS) {
    const oldestKey = uploadedImages.keys().next().value;
    if (oldestKey) uploadedImages.delete(oldestKey);
  }
  uploadedImages.set(fileId, { buffer, mimeType });

  try {
    const uploadDir = path.resolve(__dirname, 'public', 'uploads');
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, fileId), buffer);
  } catch {
    // In-memory store serves /uploads/:fileId even on read-only filesystems
  }

  return `/uploads/${fileId}`;
}

const ROAD_TRIAGE_INSTRUCTION = `Kamu adalah LaporCepat AI, asisten analisis kerusakan jalan dan infrastruktur lalu lintas di Indonesia untuk warga dan Dinas Pekerjaan Umum (PU / Bina Marga).

Tugas utamamu:
1. Periksa apakah foto benar-benar memperlihatkan kondisi jalan rusak, aspal retak, lubang jalan, bahu jalan ambles, genangan rusak, atau masalah fasilitas jalan lainnya. Jika bukan (misal swafoto, makanan, ruang rapat, meja, objek tak relevan, atau buram total), set is_valid_issue ke false dan jelaskan secara sopan di validation_message.
2. Klasifikasikan jenis kerusakan (damageType) dan tingkat keparahan (severity: Ringan, Sedang, atau Darurat). Tandai isSafetyHazard true bila lubang dalam, bahu jalan ambles, atau kondisi membahayakan pengendara/pejalan kaki secara langsung, dan tulis langkah aman di safetyWarning (sertakan rujukan 112 jika darurat).
3. Nilai kualitas bukti foto secara objektif (photoQualityScore 0-100) berdasarkan ketajaman, pencahayaan, sudut pandang, dan patokan lokasi sekitar, lalu berikan 1 saran singkat di photoFeedback.
4. Susun judul singkat faktual (title, maks 100 karakter), deskripsi kondisi jalan yang rapi dan objektif (description), instansi yang paling tepat di Indonesia (recommendedAgency, misal Dinas Pekerjaan Umum Bina Marga atau Dinas Perhubungan), dan draf pesan WhatsApp singkat (whatsappDraft) yang menyertakan lokasi/koordinat yang diberikan warga.
5. Jangan mengarang fakta yang tidak terlihat pada foto atau tidak ditulis warga.`;

const ROAD_TRIAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    is_valid_issue: { type: Type.BOOLEAN },
    validation_message: { type: Type.STRING },
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    damageType: {
      type: Type.STRING,
      enum: [
        'Jalan Berlubang',
        'Aspal Retak & Bergelombang',
        'Bahu Jalan Ambles',
        'Genangan & Drainase Jalan',
        'Marka / Rambu Rusak',
        'Kerusakan Jalan Lainnya',
      ],
    },
    severity: {
      type: Type.STRING,
      enum: ['Ringan', 'Sedang', 'Darurat'],
    },
    isSafetyHazard: { type: Type.BOOLEAN },
    safetyWarning: { type: Type.STRING },
    photoQualityScore: { type: Type.INTEGER },
    photoFeedback: { type: Type.STRING },
    recommendedAgency: { type: Type.STRING },
    whatsappDraft: { type: Type.STRING },
  },
  required: [
    'is_valid_issue',
    'validation_message',
    'title',
    'description',
    'damageType',
    'severity',
    'isSafetyHazard',
    'safetyWarning',
    'photoQualityScore',
    'photoFeedback',
    'recommendedAgency',
    'whatsappDraft',
  ],
};

const GOV_BRIEF_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: { type: Type.STRING },
    topPriorities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          locationTitle: { type: Type.STRING },
          actionRecommendation: { type: Type.STRING },
          urgencyNote: { type: Type.STRING },
        },
        required: ['locationTitle', 'actionRecommendation', 'urgencyNote'],
      },
    },
    crewDispatchTip: { type: Type.STRING },
  },
  required: ['executiveSummary', 'topPriorities', 'crewDispatchTip'],
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isTransient = status === 429 || status === 500 || status === 503 || status === 504;
      if (!isTransient || attempt === 2) throw err;
      await sleep(700 * Math.pow(2, attempt));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/uploads/:fileId', (req, res) => {
    const fileId = req.params.fileId.replace(/[^a-zA-Z0-9._-]/g, '');
    const cached = uploadedImages.get(fileId);
    if (cached) {
      res.setHeader('Content-Type', cached.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(cached.buffer);
    }
    const diskPath = path.resolve(__dirname, 'public', 'uploads', fileId);
    if (fs.existsSync(diskPath)) {
      return res.sendFile(diskPath);
    }
    return res.status(404).json({ error: 'Foto tidak ditemukan.' });
  });

  app.post('/api/uploads', (req, res) => {
    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim() || typeof mimeType !== 'string') {
      return res.status(400).json({ error: 'Data foto tidak lengkap.' });
    }
    const estimatedBytes = Math.ceil((imageBase64.length * 3) / 4);
    const check = validateImageInput(mimeType, estimatedBytes);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }
    const url = storeUploadedPhoto(imageBase64, mimeType);
    return res.json({ url });
  });

  app.post('/api/analyze-road', async (req, res) => {
    try {
      const { imageBase64, mimeType, locationName, lat, lng, notes, reusePhotoUrl } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || !imageBase64.trim() || typeof mimeType !== 'string') {
        return res.status(400).json({ error: 'Foto kondisi jalan wajib diunggah terlebih dahulu.' });
      }
      const estimatedBytes = Math.ceil((imageBase64.length * 3) / 4);
      const imageCheck = validateImageInput(mimeType, estimatedBytes);
      if (!imageCheck.valid) {
        return res.status(400).json({ error: imageCheck.error });
      }

      const safeLocation = typeof locationName === 'string' ? locationName.trim().slice(0, 200) : '';
      const safeNotes = typeof notes === 'string' ? notes.trim().slice(0, 800) : '';
      const hasCoords = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng);
      const mapsLink = hasCoords ? `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}` : '';

      const promptParts = [
        'Analisis foto kondisi jalan ini dan kembalikan hasil triase dalam format JSON sesuai skema.',
        `Nama lokasi / jalan dari warga: ${safeLocation || '[Belum diisi]'}`,
      ];
      if (mapsLink) promptParts.push(`Tautan koordinat peta: ${mapsLink}`);
      if (safeNotes) promptParts.push(`Catatan warga: ${safeNotes}`);

      const ai = getGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { mimeType, data: imageBase64 } },
              { text: promptParts.join('\n') },
            ],
          },
          config: {
            systemInstruction: ROAD_TRIAGE_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: ROAD_TRIAGE_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Respons AI kosong. Silakan coba lagi.' });
      }

      const parsed = JSON.parse(rawText);
      const analysis = normalizeRoadAiAnalysis(parsed);

      const safeReuseUrl =
        typeof reusePhotoUrl === 'string' &&
        (reusePhotoUrl.startsWith('/src/assets/images/') || reusePhotoUrl.startsWith('/uploads/'))
          ? reusePhotoUrl.slice(0, 300)
          : '';
      const photoUrl = analysis.is_valid_issue
        ? safeReuseUrl || storeUploadedPhoto(imageBase64, mimeType)
        : '';

      return res.json({ analysis, photoUrl });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'GEMINI_API_KEY_MISSING') {
        return res.status(503).json({
          error: 'GEMINI_API_KEY belum terkonfigurasi pada Secrets.',
        });
      }
      console.error('[/api/analyze-road] Error:', msg);
      return res.status(500).json({
        error: 'Gagal menganalisis foto jalan. Silakan coba beberapa saat lagi.',
      });
    }
  });

  app.post('/api/gov-brief', async (req, res) => {
    try {
      const { reports } = req.body ?? {};
      if (!Array.isArray(reports) || reports.length === 0) {
        return res.status(400).json({ error: 'Tidak ada laporan aktif untuk dirangkum.' });
      }

      const compact = reports.slice(0, 20).map((r: Record<string, unknown>, idx: number) => ({
        no: idx + 1,
        title: String(r.title ?? '').slice(0, 140),
        locationName: String(r.locationName ?? '').slice(0, 140),
        severity: String(r.severity ?? 'Sedang'),
        status: String(r.status ?? 'Dilaporkan'),
        damageType: String(r.damageType ?? ''),
        upvoteCount: Number(r.upvoteCount ?? 1),
        isSafetyHazard: Boolean(r.isSafetyHazard),
      }));

      const ai = getGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Susun ringkasan prioritas penugasan tim lapangan Dinas PU Bina Marga berdasarkan daftar laporan jalan rusak aktif berikut:\n${JSON.stringify(compact, null, 2)}`,
          config: {
            systemInstruction:
              'Kamu adalah asisten perencanaan operasional Dinas Pekerjaan Umum Bina Marga di Indonesia. Susun ringkasan eksekutif yang sangat padat, praktis, dan berorientasi tindakan dalam Bahasa Indonesia berdasarkan daftar laporan warga (prioritaskan bahaya keselamatan, tingkat Darurat, dan dukungan warga terbanyak).',
            responseMimeType: 'application/json',
            responseSchema: GOV_BRIEF_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );

      const rawText = (response.text ?? '').trim();
      const brief = JSON.parse(rawText);
      return res.json({ brief });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[/api/gov-brief] Error:', msg);
      return res.status(500).json({
        error: 'Gagal menyusun ringkasan prioritas AI saat ini.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output tidak ditemukan.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`LaporCepat server running on http://0.0.0.0:${port}`);
  });
}

startServer();
