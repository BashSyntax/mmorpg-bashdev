# Sprite Sheet Prompts — Forest Goblin

- **Sprite Folder:** `public/sprites/goblin/`
- **Category:** MONSTER · Lv. 4–6 Melee Goblin Raider
- **Zone / Context:** Emerald Meadow (0,-1)
- **Grid & Cell Size:** Default standard character scale (64x64 px per cell · 256x512 px total 4x8 sheet)
- **Existing Manual PNGs:** `idle.png`, `walk.png`, `attack.png`
- **Prompts Included (Missing animations only):** `hurt.png`, `death.png`

> **Workflow Tip:** For all non-`idle` animations below, attach `public/sprites/goblin/idle.png` as the **MASTER REFERENCE** image in your AI image generator so character design, proportions, palette, and 8-direction row order stay 100% locked.

---

## 1. Hurt — TERKENA SERANGAN (hurt)

**Save image as:** `public/sprites/goblin/hurt.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi TERKENA SERANGAN (hurt).

Instruksi khusus tambahan: tersentak mundur dengan telinga terlipat dan ekspresi meringis menahan hantaman.

Aturan wajib:
- Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), setiap sel memiliki dimensi yang sama.
- Ukuran, proporsi tubuh, dan titik pivot karakter harus konsisten, sejajar rapi di tengah setiap sel.
- 1 baris = 1 arah hadap (POV) yang TERKUNCI SAMA di ke-4 kolomnya (JANGAN memutar arah hadap karakter ke samping/belakang antar frame dalam satu baris, termasuk saat melakukan serangan atau gerakan dinamis).
- 4 kolom mewakili 4 frame animasi secara berurutan dari kiri ke kanan.
- Urutan 8 baris dari atas ke bawah wajib mengikuti standar arah hadap persis seperti gambar referensi (S, SW, W, NW, N, NE, E, SE):
  1. Baris 1: Hadap Depan (South / S).
  2. Baris 2: Hadap Serong Depan-Kiri (South-West / SW).
  3. Baris 3: Hadap Kiri (West / W).
  4. Baris 4: Hadap Serong Belakang-Kiri (North-West / NW).
  5. Baris 5: Hadap Belakang (North / N).
  6. Baris 6: Hadap Serong Belakang-Kanan (North-East / NE).
  7. Baris 7: Hadap Kanan (East / E).
  8. Baris 8: Hadap Serong Depan-Kanan (South-East / SE).
- Khusus baris 4, 5, dan 6 (NW, N, NE), karakter wajib tetap memperlihatkan bagian punggung pada seluruh 4 kolom; jika karakter memiliki jubah, tas, sayap, atau perlengkapan punggung, bagian belakangnya harus selalu terlihat jelas.
- Animasi di 4 kolom:
  - Kolom 1: posisi awal sesaat sebelum dampak serangan.
  - Kolom 2: reaksi langsung saat terkena serangan (tubuh tersentak atau menegang).
  - Kolom 3: tubuh sedikit terdorong ke belakang atau kehilangan keseimbangan sementara.
  - Kolom 4: kembali ke posisi siaga seperti gambar idle referensi.
- Pertahankan arah hadap karakter tetap terkunci pada arah baris meskipun tubuh terdorong.
- Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.
- Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```

## 2. Death — KEMATIAN (death)

**Save image as:** `public/sprites/goblin/death.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi KEMATIAN (death).

Instruksi khusus tambahan: terpelanting mundur lalu tumbang telentang tak bergerak di tanah dengan senjata terlepas.

Aturan wajib:
- Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), setiap sel memiliki dimensi yang sama.
- Ukuran, proporsi tubuh, dan titik pivot karakter harus konsisten, sejajar rapi di tengah setiap sel.
- 1 baris = 1 arah hadap (POV) yang TERKUNCI SAMA di ke-4 kolomnya (JANGAN memutar arah hadap karakter ke samping/belakang antar frame dalam satu baris, termasuk saat melakukan serangan atau gerakan dinamis).
- 4 kolom mewakili 4 frame animasi secara berurutan dari kiri ke kanan.
- Urutan 8 baris dari atas ke bawah wajib mengikuti standar arah hadap persis seperti gambar referensi (S, SW, W, NW, N, NE, E, SE):
  1. Baris 1: Hadap Depan (South / S).
  2. Baris 2: Hadap Serong Depan-Kiri (South-West / SW).
  3. Baris 3: Hadap Kiri (West / W).
  4. Baris 4: Hadap Serong Belakang-Kiri (North-West / NW).
  5. Baris 5: Hadap Belakang (North / N).
  6. Baris 6: Hadap Serong Belakang-Kanan (North-East / NE).
  7. Baris 7: Hadap Kanan (East / E).
  8. Baris 8: Hadap Serong Depan-Kanan (South-East / SE).
- Khusus baris 4, 5, dan 6 (NW, N, NE), karakter wajib tetap memperlihatkan bagian punggung pada seluruh 4 kolom; jika karakter memiliki jubah, tas, sayap, atau perlengkapan punggung, bagian belakangnya harus selalu terlihat jelas.
- Animasi di 4 kolom:
  - Kolom 1: kehilangan keseimbangan setelah menerima serangan fatal.
  - Kolom 2: mulai terjatuh dengan lutut melemah dan tubuh condong.
  - Kolom 3: tubuh jatuh menghantam permukaan dengan pakaian/jubah mengikuti gravitasi.
  - Kolom 4: pose akhir tumbang tidak bergerak sepenuhnya.
- Animasi ini BUKAN seamless loop dan TIDAK boleh kembali ke posisi idle; animasi berhenti pada pose akhir di Kolom 4.
- Pertahankan arah hadap dan orientasi tubuh karakter tetap sesuai arah hadap baris pada semua frame.
- Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.
- Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```
