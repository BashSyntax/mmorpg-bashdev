# Sprite Sheet Prompts — Vaelen (Warrior)

- **Sprite Folder:** `public/sprites/warrior/`
- **Category:** PLAYER · Vanguard Knight · Sword & Shield
- **Zone / Context:** Playable Hero Class
- **Grid & Cell Size:** Default standard character scale (64x64 px per cell · 256x512 px total 4x8 sheet)
- **Existing Manual PNGs:** `idle.png`, `walk.png`, `attack.png`
- **Prompts Included (Missing animations only):** `run.png`, `skill.png`, `defend.png`, `hurt.png`, `death.png`

> **Workflow Tip:** For all non-`idle` animations below, attach `public/sprites/warrior/idle.png` as the **MASTER REFERENCE** image in your AI image generator so character design, proportions, palette, and 8-direction row order stay 100% locked.

---

## 1. Run — BERLARI (run)

**Save image as:** `public/sprites/warrior/run.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi BERLARI (run).

Instruksi khusus tambahan: berlari maju gagah condong ke depan dengan jubah merah berkibar kencang, pedang ditarik ke samping dan perisai siap menerjang.

Aturan wajib:
- Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), setiap sel memiliki dimensi yang sama.
- Ukuran, proporsi tubuh, dan titik pivot karakter harus konsisten, sejajar rapi di tengah setiap sel.
- 1 baris = 1 arah hadap (POV) yang TERKUNCI SAMA di ke-4 kolomnya (JANGAN memutar arah hadap karakter ke samping/belakang antar frame dalam satu baris, termasuk saat melakukan serangan atau gerakan dinamis).
- 4 kolom mewakili 4 frame animasi secara berurutan dari kiri ke kanan.
- Animasi di 4 kolom:
  - Kolom 1: kaki kiri melangkah lebar ke depan dengan dorongan lari.
  - Kolom 2: transisi gerakan langkah cepat (fase melayang / ayunan tubuh).
  - Kolom 3: kaki kanan melangkah lebar ke depan dengan dorongan lari.
  - Kolom 4: transisi cepat kembali menuju frame pertama.
- Badan sedikit condong ke depan dan langkah lebih lebar serta dinamis dibandingkan animasi berjalan.
- Gerakan kaki dan ayunan lengan harus terlihat jelas serta penuh tenaga.
- Pakaian, rambut, jubah, dan aksesori berkibar atau bergerak lebih dinamis mengikuti kecepatan lari apabila tersedia.
- Senjata atau perlengkapan tetap dipegang dengan stabil saat berlari dan TIDAK menyerang.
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
- Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.
- Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.
- Animasi harus seamless loop (transisi dari Kolom 4 kembali ke Kolom 1 terasa halus dan menyambung).
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```

## 2. Skill — SKILL (skill)

**Save image as:** `public/sprites/warrior/skill.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi SKILL (skill).

Detail skill: Whirlwind Slash & Blade Storm: mengangkat pedang bercahaya emas terang lalu melepaskan tebasan energi emas melingkar berdaya hancur tinggi dengan percikan cahaya keemasan.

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
  - Kolom 1: persiapan atau charging energi yang sesuai dengan deskripsi skill.
  - Kolom 2: mengeluarkan skill utama dengan pose tegas dan efek visual sesuai deskripsi pengguna.
  - Kolom 3: puncak efek skill dan gerakan lanjutan (follow-through).
  - Kolom 4: efek menghilang dan karakter kembali ke posisi siaga seperti gambar idle referensi.
- Sesuaikan gerakan dan efek visual pada 4 kolom secara akurat dengan deskripsi skill pengguna tanpa menambahkan elemen yang bertentangan.
- Arah pelepasan skill dan efek visual wajib mengikuti arah hadap karakter pada masing-masing baris.
- Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.
- Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.
- Efek skill dan partikel tidak boleh keluar dari batas sel masing-masing.
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```

## 3. Defend — BERTAHAN (defend)

**Save image as:** `public/sprites/warrior/defend.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi BERTAHAN (defend).

Instruksi khusus tambahan: mengangkat perisai singa berbingkai emas ke depan tubuh dengan kuda-kuda rendah kokoh untuk menangkis hantaman musuh.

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
  - Kolom 1: persiapan bertahan dengan merendahkan kuda-kuda dan mengangkat pertahanan.
  - Kolom 2: mengambil posisi pertahanan penuh menghadap arah hadap baris.
  - Kolom 3: menahan serangan (tubuh sedikit mengencang dan menahan dorongan dampak).
  - Kolom 4: kembali ke posisi siaga seperti gambar idle referensi.
- Arah pertahanan wajib menghadap sesuai arah hadap karakter pada masing-masing baris.
- Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.
- Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.
- Gunakan hanya perlengkapan atau gaya bertahan yang sesuai dengan karakter referensi dan detail animasi.
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```

## 4. Hurt — TERKENA SERANGAN (hurt)

**Save image as:** `public/sprites/warrior/hurt.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi TERKENA SERANGAN (hurt).

Instruksi khusus tambahan: tersentak mundur singkat sambil menahan benturan dengan perisai dan zirah perak tetap kokoh.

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

## 5. Death — KEMATIAN (death)

**Save image as:** `public/sprites/warrior/death.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi KEMATIAN (death).

Instruksi khusus tambahan: lutut goyah lalu tumbang dramatis ke tanah dengan pedang dan perisai terlepas di samping tubuh serta jubah merah terhampar.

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
