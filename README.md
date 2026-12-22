# PRACTICAL ASSESSMENT DASHBOARD — ADTEC JTM Kampus Shah Alam

Dashboard Practical Validation & Practical Assessment pelajar AMT, ikut batch dan individu, dengan gambar pelajar.

| Bahagian | Di mana | Fungsi |
|---|---|---|
| Laman web | GitHub Pages (repo ini, Public) | Dashboard + borang kemaskini pelajar |
| Data | Google Sheet **PA Tracker – Database** dalam Drive pemilik | Senarai batch, pelajar, status X/L, log (PERSENDIRIAN) |
| Gambar | Folder Drive **022 GAMBAR STUDENT AMT** | Dibaca oleh Apps Script, dipaparkan dalam dashboard |
| Penghubung | Google Apps Script (`apps-script/Code.gs`) | API JSON antara laman dan Sheet/Drive |

Tiada data pelajar disimpan dalam GitHub. GitHub hanya menyimpan kod laman web.

## Langkah 1 — Apps Script
1. Log masuk Google (akaun pemilik folder Drive) → https://script.google.com → **New project** → namakan `PA Tracker API`.
2. Tampal semua isi `apps-script/Code.gs` → Save.
3. Pilih fungsi **setup** → Run → Review permissions → Advanced → Go to project (unsafe) → Allow.
   *Execution log* memaparkan pautan database dan **PIN pengajar**.
4. Pilih **importAllFromTrackingFolder** → Run (import fail `Sem N - x/yyyy Practical Assessment Tracking`).
5. Run **linkFromChecklists**: no. matrik diambil dari fail `AMT_xxxxx_checklist.docx` (padanan No. IC) dan gambar dipautkan. Pelajar juga boleh pautkan gambar sendiri di skrin Kemaskini.
6. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone** → salin URL `/exec`.

## Langkah 2 — Sambungkan laman
Edit `config.js` dan tampal URL tadi ke dalam `API_URL`.

## Langkah 3 — GitHub Pages
Settings → Pages → Deploy from a branch → `main` / root → Save.
- Dashboard: `https://zulhisham-aviation.github.io/practical-assessment-dashboard/`
- Borang pelajar: `…/practical-assessment-dashboard/?page=update`

Tanpa `API_URL`, laman dibuka dalam **mod demo** (nama contoh).

## Tambah batch terbaharu
1. Simpan checklist batch baharu dalam folder **022 GAMBAR STUDENT AMT** dengan nama `AMT_<batch>_checklist.docx` (cth. `AMT_12027_checklist.docx`), format jadual sama: BIL | GAMBAR | NAMA | NO. IC | NO MATRIK.
2. Buka projek Apps Script **PA Tracker API** → pilih fungsi **importNewBatches** → Run.
3. Siap. Batch muncul dalam dashboard bersama nama, No. KP, no. matrik dan gambar pelajar. Semester dikira automatik daripada tarikh intake (1/yyyy = Januari, 2/yyyy = Julai), dan susunan dashboard bermula dari Semester 1.

Tiada deploy semula diperlukan untuk menambah batch.

## Status tugasan
Setiap tugasan ada dua tanda berasingan: **Validation** dan **Assessment** (boleh ditanda serentak).
Dalam sheet *Records*: `X` = Validation sahaja, `A` = Assessment sahaja, `L` = kedua-dua.

## Kemaskini kod Apps Script
Deploy → Manage deployments → Edit → Version: New version → Deploy (URL kekal sama).
