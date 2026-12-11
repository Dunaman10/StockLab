# Product Requirements Document (PRD): StockLab

**Nama Aplikasi:** StockLab (Sistem Manajemen Inventaris Barang Riset)

**Target Pengguna:** Periset, Teknisi Lab, dan Koordinator Lab (BRIN)

**Status Dokumen:** v2.1 (MVP Ready — Terintegrasi Data Real Excel, Offline-First & Cross-Platform iOS/Android/Desktop)

## 1. Konteks & Latar Belakang Masalah

### Masalah Utama

Di laboratorium riset, pencatatan ~617 jenis alat dan bahan yang tersebar di 14 lemari penyimpanan (mulai dari bahan kimia botolan, mata bor, amplas, hingga alat kerja) masih dilakukan secara manual di Excel dan baru direkap di akhir bulan. Proses ini memakan waktu, rawan kekeliruan hitung (*human error*), dan menyulitkan pelacakan perpindahan maupun pemakaian barang.

### Mengapa Tidak Memakai Sistem Kasir (Barcode per Item)?

Pendekatan *point-of-sale* (menempel barcode di tiap barang + alat *scanner* fisik) tidak realistis untuk barang berukuran mikro/pecahan (misal satu buah mata bor) serta menambah biaya pengadaan *hardware*.

### Solusi yang Dipilih (StockLab)

Membangun **StockLab**, aplikasi web **mobile-first**, **offline-first (PWA)**, dan **cross-platform** (optimal di Android, iOS/iPhone, dan Desktop) berbasis **Dual QR Code (Level Lemari & Level Laci)** dengan konsep *self-service*. Periset cukup memindai QR menggunakan HP masing-masing, mencatat pengambilan/pemakaian dalam **< 10 detik** meski kondisi sinyal di dalam lab lemah, dan sistem secara otomatis menghasilkan rekap bulanan Excel yang rapi.

## 2. Tech Stack & Arsitektur Teknis

AI Agent wajib mematuhi *tech stack* dan standar berikut selama implementasi **StockLab**:

* **Framework:** Next.js (App Router, TypeScript)

* **Database & Auth:** Supabase (PostgreSQL + Supabase Auth)

* **ORM:** Drizzle ORM (wajib gunakan `db.transaction` untuk operasi mutasi stok agar atomik dan bebas *race condition*)

* **UI Library:** Mantine UI (`@mantine/core`, `@mantine/hooks`, `@mantine/notifications`, `@mantine/dates`, `mantine-datatable`) — fokus pada tampilan adaptif (*mobile-first* untuk halaman scan QR dan dashboard padat data untuk desktop/admin).

* **Validasi Form & Schema:** `@mantine/form` + `zod` (menggunakan `mantine-form-zod-resolver`)

* **Offline-First Storage:** `Dexie.js` (IndexedDB wrapper) untuk *pre-caching* katalog barang (~617 item, <200 KB) dan antrean transaksi offline (*sync queue*).

* **In-App QR Scanner:** `html5-qrcode` atau `@yudiel/react-qr-scanner` (wajib HTTPS agar kamera web berjalan di iOS Safari & Android Chrome).

* **Ekspor Excel:** `ExcelJS` (mendukung multi-sheet, *styling*, kop laporan, dan rumus otomatis).

* **Generator QR Code:** `qrcode` / `react-qr-code` + CSS `@media print` untuk cetak stiker massal.

* **Mobile Experience:** Progressive Web App (PWA) dengan `manifest.json` (nama aplikasi: `StockLab`) dan meta tag khusus Apple (`apple-mobile-web-app-capable`, `apple-touch-icon`).

## 3. Peran Pengguna (User Roles)

1. **Periset (`RESEARCHER`):**

   * Memindai QR Lemari/Laci (via In-App Scanner atau kamera) untuk mengambil barang (`OUT`), menandai kemasan bahan kimia sudah dibuka (`OPEN_PACKAGE`), meminjam/mengembalikan alat (`BORROW`/`RETURN`), atau mencatat perpindahan lokasi barang (`TRANSFER`).

   * Melihat riwayat transaksi pribadi.

2. **Admin / Teknisi Lab (`ADMIN`):**

   * Kelola master data lokasi (Lemari & Laci) dan master barang.

   * Mencetak stiker QR secara massal.

   * Menambah stok masuk (`IN`) dan melakukan *Quick Stock Opname* (`ADJUSTMENT`).

   * Mengunduh laporan rekap bulanan dalam format `.xlsx`.

3. **Kepala Lab / Viewer (`VIEWER` - Opsional):**

   * Akses *read-only* ke dashboard statistik pemakaian dan unduh laporan Excel.

## 4. Fitur Utama & Alur Pengguna (Core Features)

### 4.1. Sistem Dual QR, In-App Scanner & Satu Rute Dinamis (`/q/[code]`)

Semua stiker QR StockLab menggunakan pola URL tunggal: `https://<domain>/q/<qr_code>`.

* **In-App QR Scanner (`/scan`):** Menyediakan tombol **"Scan QR"** langsung di dalam aplikasi (menonjol di *bottom navigation* mobile). Ini sangat krusial bagi pengguna **iOS/iPhone** agar pemindaian tetap berada di dalam sesi PWA yang sama (menghindari terpisahnya *cookies* & `IndexedDB` antara Safari biasa dan PWA *Home Screen*).

* **Jika `location.type === 'CABINET'` (QR Lemari):**

  * Menampilkan daftar laci (*drawer*) di dalam lemari tersebut (atau langsung daftar barang jika lemari kecil seperti Lemari 9–12 yang tidak butuh laci).

  * Menyediakan kolom pencarian cepat khusus barang-barang di dalam lemari tersebut.

* **Jika `location.type === 'DRAWER'` (QR Laci):**

  * Sangat krusial untuk lemari padat (`Lemari 1`, `Lemari 2`, `Lemari 6` yang masing-masing berisi >100 item).

  * Langsung menampilkan daftar ringkas barang di dalam laci tersebut dengan tombol aksi cepat agar transaksi selesai dalam **< 10 detik**.

  * Menampilkan *breadcrumb* navigasi (contoh: `Lemari 2 / Laci 3`) agar pengguna bisa naik satu level tanpa scan ulang.

### 4.2. Arsitektur Offline-First & Cross-Platform Foreground Sync

Karena sinyal di dalam ruang lab kurang stabil dan **iOS Safari tidak mendukung Service Worker Background Sync API**:

* **Local Cache (`Dexie.js`):** Saat aplikasi dibuka dalam kondisi online, seluruh data `locations` dan `items` di-cache ke `IndexedDB`. Halaman `/q/[code]` membaca dari cache lokal terlebih dahulu agar terbuka instan.

* **Offline Transaction Queue:** Jika periset menekan **Simpan** saat sinyal putus/lemah, transaksi langsung disimpan ke tabel lokal `pending_sync_queue` dengan `client_tx_id` (UUID) dan menampilkan notifikasi: *"Tersimpan di HP — otomatis terkirim saat sinyal kembali."*

* **Foreground Sync (Kompatibel iOS & Android):** Jangan bergantung pada *Background Sync*. Pemicu sinkronisasi antrean wajib dijalankan di *foreground* melalui:
  1. Event `window.addEventListener('online')`
  2. Event `document.addEventListener('visibilitychange')` saat pengguna membuka kembali aplikasi/tab
  3. Saat komponen utama (*AppShell*) dimuat dalam kondisi online
  4. Tombol manual **"Kirim Antrean (N)"** yang muncul di header jika ada transaksi tertunda.

* **Ketahanan Cache iOS (ITP 7-Day Rule):** Karena Safari non-PWA dapat menghapus cache setelah 7 hari tidak dibuka, sistem wajib melakukan *silent background refresh* katalog (<200 KB) setiap kali aplikasi dibuka dalam kondisi online.

### 4.3. Karakteristik Barang Lab (Berdasarkan Data Real Excel)

* **Tipe Barang (`item_type`):**

  * `CONSUMABLE` (Habis pakai: mata bor, amplas, bahan kimia, sarung tangan).

  * `RETURNABLE` (Alat pinjam: mesin bor, jangka sorong, multimeter).

* **Spesifikasi Kemasan (`package_spec`):** Memisahkan jumlah wadah (`current_stock` + `unit`, misal `3 botol`) dengan ukuran kemasan (`package_spec`, misal `500 g` atau `250 ml`) khusus untuk bahan kimia/reagen.

* **Status Kemasan / Kondisi (`condition_status`):** Mendukung status `BARU`, `TERBUKA` (sudah dibuka/dipakai sebagian), `BEKAS`, dan `HABIS`.

  * *Aturan MVP untuk Bahan Kimia:* Jika periset mengambil sebagian isi dari botol/dus yang masih segel, periset tidak perlu menimbang sisa gramnya—cukup tekan aksi **"Tandai Sudah Dibuka"** (`OPEN_PACKAGE`) + catatan singkat jika perlu.

* **Barang Tidak Terhitung (`is_uncountable`):** Untuk barang seperti *"Selang dan kabel"* atau *"Sampel pipa"* yang di Excel tertulis `"banyak"`, sistem tidak memaksa input angka, melainkan cukup status ketersediaan (`Tersedia` / `Menipis` / `Habis`).

* **Kepemilikan Khusus (`owner_label`):** Default `"Umum Lab"`, namun dapat diisi nama pemilik/grup tertentu (contoh: `"Pak Hubby"`) agar barang pribadi/proyek khusus yang tersimpan di lemari bersama tetap teridentifikasi jelas.

### 4.4. Pola Inventory Ledger & Transaksi Pindah Lokasi (`TRANSFER`)

* Setiap mutasi stok dicatat sebagai baris *append-only* di tabel `inventory_transactions`: `IN`, `OUT`, `OPEN_PACKAGE`, `BORROW`, `RETURN`, `TRANSFER`, `ADJUSTMENT`, `BROKEN_LOST`.

* **Fitur Pindah Lokasi (`TRANSFER`):** Memudahkan periset memindahkan barang dari satu lemari/laci ke lokasi lain (misal: dari `Lemari 4` ke `Lemari buku`) tanpa menghapus data, sekaligus mencatat riwayat perpindahannya.

### 4.5. Zero-Friction Authentication & Panduan Install PWA

* Gunakan sesi login jangka panjang (*persistent session*) di browser HP periset agar tidak perlu login ulang setiap mengambil barang.

* **Smart Install Banner:**
  * **Android / Desktop Chrome:** Tangkap event `beforeinstallprompt` untuk menampilkan tombol *"Install StockLab"*.
  * **iOS / iPhone Safari:** Deteksi perangkat iOS yang belum berjalan dalam mode `standalone`, lalu tampilkan banner panduan ringan (bisa ditutup): *"Untuk akses lebih cepat & tahan offline, ketuk ikon **Share** → pilih **Add to Home Screen**."*

### 4.6. Quick Stock Opname & Peringatan Stok Menipis

* **Low Stock Alert:** Jika `current_stock <= min_stock`, tampilkan indikator merah di dashboard admin.

* **Stock Opname:** Admin dapat mencocokkan stok fisik dengan sistem dan mencatat selisihnya sebagai transaksi `ADJUSTMENT` beserta alasannya.

### 4.7. Ekspor Rekap Bulanan Excel (`ExcelJS`)

Admin memilih periode (Bulan & Tahun) untuk mengunduh satu file `.xlsx` dengan struktur:

1. **Sheet 1: `Log Transaksi Bulanan` (Sheet Baru)** — Berisi riwayat lengkap transaksi di bulan terpilih: Tanggal & Waktu, Nama Periset, Lokasi (Lemari/Laci), Nama Barang, Jenis Transaksi (`Ambil`, `Buka Kemasan`, `Pinjam`, `Pindah`, dll.), Jumlah, Stok Akhir, dan Keterangan.

2. **Sheet 2 dst.: Sheet per Lemari (`Lemari 1`, `Lemari 2`, ..., `Lemari buku`)** — Mempertahankan format familiar milik tim lab berisi daftar stok terkini per lemari (No, Nama Barang, Jumlah, Satuan, Ukuran Kemasan, Status Kondisi, Pemilik, Keterangan).

### 4.8. Cetak Label QR Massal & Seeding Data Awal

* **Cetak QR:** Halaman admin untuk mencetak label QR lemari/laci dalam layout grid siap potong (menampilkan QR, nama lokasi, branding kecil `StockLab`, dan kode teks).

* **Data Seeding MVP:** Menyediakan skrip *seeding* (`src/db/seed.ts`) untuk mengimpor ~617 item awal dari file Excel yang sudah dibersihkan (*data cleaning* typo satuan & penggabungan data) agar saat demo MVP ke klien, seluruh 14 lemari sudah langsung terisi data asli.

## 5. Rancangan Skema Database (Drizzle ORM / PostgreSQL)

Gunakan struktur relasional berikut sebagai acuan utama di `src/db/schema.ts`:

### 1. `users` (Sinkron dengan Supabase Auth)

* `id`: `uuid` (PK)

* `name`: `text` (Not Null)

* `email`: `text` (Unique, Not Null)

* `role`: `enum('RESEARCHER', 'ADMIN', 'VIEWER')` (Default: `'RESEARCHER'`)

* `created_at`: `timestamp`

### 2. `locations` (Self-Referencing untuk Dual QR)

* `id`: `uuid` (PK)

* `name`: `text` (Not Null, misal: `"Lemari 1"`, `"Laci Mata Bor"`)

* `type`: `enum('CABINET', 'DRAWER')` (Not Null)

* `parent_id`: `uuid` (FK -> `locations.id`, Nullable; `null` jika `CABINET`)

* `qr_code`: `text` (Unique, Not Null, misal: `LM-01`, `LM-01-LC-02`)

* `description`: `text` (Nullable)

* `created_at`: `timestamp`

### 3. `items` (Master Barang)

* `id`: `uuid` (PK)

* `location_id`: `uuid` (FK -> `locations.id`, Not Null)

* `name`: `text` (Not Null, misal: `"Aluminium oxide"`, `"Mata Bor Besi 5mm"`)

* `sku`: `text` (Unique, Nullable)

* `item_type`: `enum('CONSUMABLE', 'RETURNABLE')` (Not Null, Default: `'CONSUMABLE'`)

* `unit`: `text` (Not Null, default: `'pcs'`; misal `'botol'`, `'dus'`, `'box'`, `'pack'`, `'buah'`)

* `package_spec`: `text` (Nullable — ukuran kemasan, misal: `'500 g'`, `'250 ml'`, `'100 sheets'`)

* `current_stock`: `numeric(10, 2)` (Not Null, Default: `0`)

* `min_stock`: `numeric(10, 2)` (Not Null, Default: `0`)

* `is_uncountable`: `boolean` (Not Null, Default: `false` — untuk barang berstatus `"banyak"`)

* `condition_status`: `enum('BARU', 'TERBUKA', 'BEKAS', 'HABIS')` (Not Null, Default: `'BARU'`)

* `owner_label`: `text` (Not Null, Default: `'Umum Lab'` — misal: `'Pak Hubby'`)

* `notes`: `text` (Nullable)

* `created_at`: `timestamp`

* `updated_at`: `timestamp`

### 4. `inventory_transactions` (Inventory Ledger — Append Only)

* `id`: `uuid` (PK)

* `client_tx_id`: `uuid` (Unique, Nullable — *idempotency key* dari offline sync queue)

* `item_id`: `uuid` (FK -> `items.id`, Not Null)

* `user_id`: `uuid` (FK -> `users.id`, Not Null)

* `type`: `enum('IN', 'OUT', 'OPEN_PACKAGE', 'BORROW', 'RETURN', 'TRANSFER', 'ADJUSTMENT', 'BROKEN_LOST')` (Not Null)

* `quantity`: `numeric(10, 2)` (Not Null, Default: `0`)

* `stock_before`: `numeric(10, 2)` (Not Null)

* `stock_after`: `numeric(10, 2)` (Not Null)

* `target_location_id`: `uuid` (FK -> `locations.id`, Nullable — diisi khusus jika `type === 'TRANSFER'`)

* `notes`: `text` (Nullable — kegiatan riset, alasan rusak/patah, atau catatan opname)

* `created_at`: `timestamp` (Default: `now()`)

## 6. Struktur Halaman & Routing (Next.js App Router)

* `/login` — Halaman login (persistent session).

* `/scan` — **In-App QR Scanner:** Akses kamera belakang (`facingMode: "environment"`) langsung di dalam aplikasi untuk memindai QR Lemari/Laci dan mengarahkan ke `/q/[code]`.

* `/q/[code]` — **Halaman Inti (Mobile-First & Offline-First):** Deteksi otomatis QR Lemari atau QR Laci, tampilkan daftar laci atau daftar barang dengan aksi cepat (`Ambil`, `Tandai Sudah Dibuka`, `Pinjam/Kembali`, `Pindah Lokasi`).

* `/dashboard` — Ringkasan stok menipis, barang yang sedang dipinjam, indikator status sinkronisasi offline, dan aktivitas transaksi terbaru.

* `/inventory` — Manajemen Master Barang (CRUD, filter per lemari/laci/pemilik, restock).

* `/locations` — Manajemen Hierarki Lemari & Laci + tombol **Cetak QR Massal**.

* `/transactions` — Log riwayat seluruh transaksi (Ledger) dengan filter tanggal, user, dan tipe.

* `/opname` — Antarmuka *Quick Stock Opname* per lemari/laci.

* `/reports` — Halaman pemilihan periode dan unduh Rekap Bulanan Excel (`.xlsx`).

## 7. Aturan Teknis & Non-Functional Requirements

1. **Integritas Stok (Atomic Transaction):** Setiap mutasi stok (`OUT`, `IN`, `OPEN_PACKAGE`, `BORROW`, `RETURN`, `TRANSFER`, `ADJUSTMENT`) **wajib** dibungkus dalam `db.transaction()`. Validasi bahwa `current_stock >= quantity` sebelum mengurangi stok (kecuali untuk item `is_uncountable = true`).

2. **Idempotensi Offline Sync:** Endpoint sinkronisasi transaksi wajib mengecek `client_tx_id`. Jika `client_tx_id` sudah ada di database, kembalikan status `200 OK` tanpa menduplikasi mutasi stok.

3. **Adaptasi Cross-Device (Mobile vs. Desktop):**
   * **Mobile (Android & iOS):** Gunakan *Bottom Navigation Bar* dengan tombol **Scan QR** di tengah, tombol sentuh minimal `44x44px`, perhatikan *safe area inset* (`env(safe-area-inset-bottom)`) untuk layar iPhone ber-notch/Dynamic Island, dan hindari gambar berat di halaman `/q/[code]`.
   * **Desktop / Tablet:** Gunakan *Sidebar Navigation* (Mantine `AppShell`) dengan tabel data padat (`mantine-datatable`) untuk kenyamanan admin saat *stock opname*, kelola master data, dan ekspor Excel.

4. **Fokus MVP:** Prioritaskan penyelesaian alur inti (Seeding data Excel -> In-App Scan QR Offline-First -> Catat Transaksi -> Export Excel Bulanan) untuk segera didemokan kepada klien sebelum membahas skema infrastruktur/maintenance jangka panjang.