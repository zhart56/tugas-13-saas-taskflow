# TaskFlow — SaaS Manajemen Tugas Multi-Tenant

Aplikasi SaaS multi-tenant sederhana (manajemen proyek & tugas) yang dibangun untuk
membuktikan penerapan tiga prinsip **Twelve-Factor App** pada soal nomor 4 Tugas 13
mata kuliah **CAK3EAB3 Komputasi Awan dan Terdistribusi**:

| Prinsip Twelve-Factor | Penerapan pada kode |
|---|---|
| **I. Codebase** | Satu codebase (repositori Git ini) berisi back-end `src/` dan front-end `public/`; satu aplikasi, banyak deploy (dev/production hanya beda environment). |
| **II. Dependencies** | Semua dependensi dideklarasikan eksplisit di `package.json` + `package-lock.json` dan dipasang ke `node_modules/` — tidak ada dependensi implisit dari sistem. |
| **III. Config** | Semua konfigurasi (PORT, SESSION_SECRET, DATA_DIR, dll.) dibaca dari environment variables (`src/config.js` + `.env`); template `.env.example` di-commit, file `.env` asli tidak. |

Selain itu diterapkan pula: **Logs** sebagai event stream JSON ke stdout (`src/logger.js`),
dan aplikasi dijalankan sebagai **proses stateless** yang siap di-scale horizontal
(state disimpan di luar proses pada data store).

## Fitur

- **Multi-tenant** — 3 tenant demo dengan data terisolasi penuh (Acme, Nusantara, Siberindo)
- **Dashboard** — statistik tugas, progres per proyek, deadline terdekat, aktivitas terbaru
- **Papan kanban** — drag & drop antar kolom (Backlog → Dikerjakan → Review → Selesai)
- **CRUD tugas** — prioritas, assignee, tenggat, pencarian & filter
- **Tim & aktivitas** — beban kerja anggota dan jejak audit
- **Keamanan dasar** — hash password (scrypt), token sesi, rate limit login, security headers

## Menjalankan

Prasyarat: Node.js ≥ 18.

```bash
# 1. Pasang dependencies (dideklarasikan di package.json)
npm install

# 2. Siapkan konfigurasi environment
cp .env.example .env

# 3. Jalankan aplikasi
npm start
# → buka http://127.0.0.1:4000
```

Mode pengembangan (auto-reload):

```bash
npm run dev
```

Smoke test API (server harus berjalan):

```bash
npm test
```

## Akun demo

Password untuk semua akun: `demo123`

| Tenant | Email |
|---|---|
| PT Acme Sejahtera | andini@acme.co.id |
| Nusantara Grup | eka@nusantara.co.id |
| Siberindo Teknologi | indra@siberindo.co.id |

## Struktur kode

```
taskflow-saas/
├── package.json          # deklarasi dependencies (Twelve-Factor II)
├── package-lock.json     # versi eksak untuk build yang reprodusibel
├── .env.example          # template konfigurasi (Twelve-Factor III)
├── .gitignore            # .env & data runtime tidak di-commit
├── src/
│   ├── server.js         # entry point — Express, static front-end + API
│   ├── config.js         # pembacaan environment variables (Twelve-Factor III)
│   ├── logger.js         # log event stream JSON ke stdout (Twelve-Factor XI)
│   ├── passwords.js      # hashing scrypt (built-in crypto)
│   ├── seed-data.js      # data demo 3 tenant
│   ├── store.js          # persistensi JSON (data di luar proses)
│   ├── middleware/auth.js # sesi & guard multi-tenant
│   └── routes/
│       ├── auth.js       # login/logout/me + rate limit
│       ├── tasks.js      # CRUD tugas (scoped per tenant)
│       └── workspace.js  # dashboard, proyek, tim, aktivitas, health
├── public/               # front-end (HTML/CSS/JS, disajikan oleh server yang sama)
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js
└── tests/smoke.test.js   # pengujian API + isolasi antar tenant
```

## Catatan desain

- **Satu proses, dua peran**: Express menyajikan REST API (`/api/*`) sekaligus
  file statis front-end, sehingga front-end & back-end tetap satu codebase.
- **Isolasi tenant**: setiap request membawa token sesi yang memuat `tenantId`;
  seluruh query dibatasi pada tenant tersebut — tenant lain tidak dapat melihat
  ataupun mengubah data (diverifikasi di `tests/smoke.test.js`).
- Untuk production nyata, JSON store tinggal diganti PostgreSQL lewat perubahan
  konfigurasi — kode aplikasi tidak berubah.
