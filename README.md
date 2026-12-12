# LaporCepat — Peta Pantau & Pelaporan Jalan Rusak Berbasis AI

**LaporCepat** adalah aplikasi web pelaporan dan pemantauan jalan rusak berbasis peta interaktif Google Maps dan Gemini AI multimodal yang menghubungkan **Warga** dengan **Pemerintah (Dinas Pekerjaan Umum / Bina Marga)** secara transparan.

Dibangun untuk **Mini Hackathon DevFest Surabaya 2026** (*Everyday Problem Solver with AI*).

---

## Masalah yang Diselesaikan

- **Hambatan pelaporan warga:** Warga kerap bingung menentukan instansi tujuan, enggan menulis laporan formal, atau mengunggah foto bukti tanpa konteks lokasi yang memadai.
- **Minim transparansi progres:** Warga jarang mengetahui apakah laporan sudah diverifikasi, sedang diperbaiki, atau telah selesai.
- **Prioritisasi lapangan pemerintah:** Petugas Dinas PU membutuhkan cara cepat untuk mengurutkan titik jalan rusak berdasarkan risiko keselamatan, tingkat keparahan, dan tingkat dampak ke warga.

---

## Fitur Utama

### 1. Peta Interaktif Laporan Jalan Rusak (Halaman Utama)
- Menampilkan seluruh titik laporan warga di peta **Google Maps** dengan pin berwarna berdasarkan status dan tingkat keparahan:
  - Merah: **Darurat**
  - Oranye: **Sedang**
  - Biru: **Ringan**
  - Hijau: **Selesai**
- Panel daftar laporan tersinkronisasi dengan peta lengkap dengan pencarian nama jalan, filter status (`Dilaporkan`, `Diverifikasi`, `Sedang Diperbaiki`, `Selesai`), filter tingkat kerusakan, serta perbandingan foto **Sebelum vs Sesudah Perbaikan**.

### 2. Pelaporan Cepat Warga dengan AI Multimodal
- Unggah foto kondisi jalan (atau uji cepat dengan foto contoh bawaan) dan tandai titik lokasi melalui klik peta interaktif atau GPS browser.
- **Gemini Multimodal AI** (`POST /api/analyze-road`) otomatis melakukan:
  - **Validasi foto:** Menolak secara sopan foto yang bukan merupakan kerusakan jalan.
  - **Audit kualitas bukti (0–100):** Menilai kejelasan foto beserta saran perbaikan konkret.
  - **Deteksi bahaya dini:** Memunculkan peringatan keselamatan beserta rujukan darurat `112` untuk lubang dalam / bahu jalan ambles.
  - **Triase otomatis:** Menentukan jenis kerusakan, tingkat keparahan, instansi tujuan, judul/deskripsi faktual, dan draf bagikan WhatsApp.
- Warga lain dapat memberikan konfirmasi dukungan (**+1 Warga**) pada laporan aktif.

### 3. Panel Prioritas Pemerintah (Dinas PU)
- Antrean laporan terurut otomatis berdasarkan skor prioritas (keparahan + bahaya keselamatan + jumlah dukungan warga).
- **Ringkasan Prioritas AI** (`POST /api/gov-brief`) menyusun ringkasan eksekutif penugasan tim lapangan dan 3 titik prioritas teratas.
- Formulir **Tindak Lanjut Dinas PU** untuk memperbarui status penanganan, menambahkan catatan resmi lapangan, mengatur estimasi selesai, dan mengunggah foto bukti sesudah perbaikan.

### 4. Dual Role & Akses Uji Coba Cepat
- **Login Google (Firebase Authentication + Cloud Firestore):** Menyimpan laporan, dukungan warga, dan pembaruan petugas secara persisten di cloud.
- **Akses Cepat Demo 1-Klik:** Tersedia tombol **Demo Warga** dan **Demo Pemerintah (Dinas PU)** di menu **Masuk** sehingga dewan juri dapat langsung menguji kedua peran secara menyeluruh tanpa registrasi.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **AI Multimodal & Structured Outputs:** Google Gemini API (`@google/genai`)
- **Peta & Geospasial:** Google Maps Platform (Maps JavaScript API & Advanced Markers melalui `@vis.gl/react-google-maps`), Browser Geolocation API
- **Backend:** Node.js, Express (`server.ts`)
- **Autentikasi & Database:** Firebase Authentication (Google Sign-In), Cloud Firestore & Firestore Security Rules (`firestore.rules`)
- **Deployment:** Google Cloud Run

---

## Struktur Proyek

```text
├── server.ts                    # Express server + endpoint AI (/api/analyze-road, /api/gov-brief, /api/uploads)
├── firestore.rules              # Aturan keamanan Firestore berbasis peran (Warga & Pemerintah)
├── firebase-blueprint.json      # Skema entitas dan koleksi Firestore
├── src/
│   ├── App.tsx                  # Tata letak utama, state peran, sinkronisasi Firestore & Google Maps
│   ├── components/
│   │   ├── Header.tsx           # Navigasi Peta Laporan, Panel Dinas, tombol Lapor Jalan & Masuk
│   │   ├── RoadMapPanel.tsx     # Peta Google Maps interaktif dengan AdvancedMarker & InfoWindow
│   │   ├── ReportCardList.tsx   # Daftar laporan tersinkronisasi + filter & dukungan (+1)
│   │   ├── ReportDetailDrawer.tsx # Detail laporan, Before–After, audit AI & form Dinas PU
│   │   ├── ReportComposerModal.tsx # Form pelaporan warga + pemilih titik peta + triase Gemini AI
│   │   ├── GovDashboard.tsx     # Panel Prioritas Dinas PU + Ringkasan Prioritas AI
│   │   └── AuthRoleModal.tsx    # Login Google Firebase + akses cepat Demo Warga & Demo Pemerintah
│   ├── lib/
│   │   ├── firebase.ts          # Inisialisasi Firebase Auth & Firestore
│   │   └── roadReportService.ts # Layanan baca/tulis Firestore & batch upvote atomik
│   ├── utils/                   # Utilitas pemrosesan gambar, skor prioritas, dan unit test
│   └── data/seedRoadReports.ts  # Data contoh laporan awal & preset uji cepat
└── package.json
```

---

## Menjalankan Secara Lokal

### Prasyarat
- Node.js 22+
- API Key **Google Gemini** (`GEMINI_API_KEY`)
- API Key **Google Maps JavaScript API** (`VITE_GOOGLE_MAPS_API_KEY`)

### Langkah Instalasi

```bash
# 1. Clone repository
git clone <url-repository-anda>
cd <nama-folder-repo>

# 2. Instal dependensi
npm install

# 3. Salin konfigurasi environment
cp .env.example .env
# Lalu isi GEMINI_API_KEY dan VITE_GOOGLE_MAPS_API_KEY di file .env

# 4. Jalankan server pengembangan (port 3000)
npm run dev
```

Buka `http://localhost:3000` di browser.

### Perintah Build, Lint & Pengujian

```bash
# Typecheck TypeScript
npm run lint

# Jalankan unit test logika prioritas & validasi
npx tsx --test src/utils/reportHelpers.test.ts src/utils/roadHelpers.test.ts

# Build produksi
npm run build

# Jalankan server produksi
NODE_ENV=production npm start
```

---

## Deployment ke Google Cloud Run

Aplikasi ini siap di-deploy langsung melalui fitur **Deploy to Cloud Run** di Google AI Studio maupun melalui `gcloud run deploy` dengan:
- Build command: `npm run build`
- Start command: `npm start` (menjalankan `node server.ts` pada port `PORT` / default `3000`)
- Environment variables: `GEMINI_API_KEY` dan `VITE_GOOGLE_MAPS_API_KEY`
