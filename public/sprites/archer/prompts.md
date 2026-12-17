# Sprite Sheet Prompts — Rowan (Archer — Gale-Clockwork Falconer)

- **Sprite Folder:** `public/sprites/archer/`
- **Category:** PLAYER · Gale-Clockwork Falconer · Brass Ether-Gear Recurve Bow & Clockwork Falcon
- **Zone / Context:** Playable Hero Class
- **Grid & Cell Size:** Default standard character scale (64x64 px per cell · 256x512 px total 4x8 sheet)
- **Existing Manual PNGs:** `idle.png`, `walk.png`, `attack.png`, `skill.png`, `hurt.png`, `death.png`
- **Prompts Included (ALL required animations):** `idle.png`, `walk.png`, `run.png`, `attack.png`, `skill.png`, `defend.png`, `hurt.png`, `death.png`

> **Workflow Tip:** For all non-`idle` animations below, attach `public/sprites/archer/idle.png` as the **MASTER REFERENCE** image in your AI image generator so character design, proportions, palette, and 8-direction row order stay 100% locked.

---

## 1. Idle — IDLE (MASTER REFERENCE)

**Save image as:** `public/sprites/archer/idle.png`

```text
Buatkan gambar 2D pixel art sprite sheet bergaya 32-bit Japanese Anime JRPG (seperti Octopath Traveler / Star Ocean Second Story R) untuk karakter: Pemanah ikonik Gale-Clockwork Falconer bergaya 32-bit JRPG (TANPA tudung hijau): rambut pirang sampanye acak-acakan dengan kacamata penerbang kuningan antik berlensa pirus pucat bertengger di dahi, jubah bahu asimetris biru dongker-indigo berlis emas antik di atas tunik gading hangat dengan tali dada kulit gelap bersilang, sarung tangan dan sepatu bot kulit cokelat tua, tabung panah pinggul berlis merah marun berisi panah berbulu pucat, memegang busur lengkung mekanis kuningan-gading dengan roda gigi ether pirus pucat bercahaya di dekat pegangan, serta elang mekanis kuningan-cokelat mungil bertengger rapi di lengan kiri/bahu.

Catatan penting: Sprite sheet idle ini akan digunakan sebagai MASTER REFERENCE untuk seluruh animasi karakter berikutnya, jadi detail desain, proporsi, dan warna harus sangat jelas serta konsisten.

Aturan wajib:
- Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), setiap sel memiliki dimensi yang sama.
- Ukuran, proporsi tubuh, dan titik pivot karakter harus konsisten, sejajar rapi di tengah setiap sel.
- 1 baris = 1 arah hadap (POV) yang TERKUNCI SAMA di ke-4 kolomnya (JANGAN memutar arah hadap karakter ke samping/belakang antar frame dalam satu baris, termasuk saat melakukan serangan atau gerakan dinamis).
- 4 kolom mewakili 4 frame animasi secara berurutan dari kiri ke kanan.
- Animasi di 4 kolom: gerakan idle bernapas halus; rambut, pakaian, jubah, dan aksesori bergerak perlahan apabila tersedia. Senjata atau perlengkapan tetap diam di posisi siaga dan TIDAK menyerang.
- Urutan 8 baris dari atas ke bawah wajib mengikuti standar arah hadap berikut (S, SW, W, NW, N, NE, E, SE):
  1. Baris 1: Hadap Depan (South / S).
  2. Baris 2: Hadap Serong Depan-Kiri (South-West / SW).
  3. Baris 3: Hadap Kiri (West / W).
  4. Baris 4: Hadap Serong Belakang-Kiri (North-West / NW).
  5. Baris 5: Hadap Belakang (North / N).
  6. Baris 6: Hadap Serong Belakang-Kanan (North-East / NE).
  7. Baris 7: Hadap Kanan (East / E).
  8. Baris 8: Hadap Serong Depan-Kanan (South-East / SE).
- Khusus baris 4, 5, dan 6 (NW, N, NE), karakter wajib tetap memperlihatkan bagian punggung pada seluruh 4 kolom; jika karakter memiliki jubah, tas, sayap, atau perlengkapan punggung, bagian belakangnya harus selalu terlihat jelas.
- Animasi harus seamless loop (transisi dari Kolom 4 kembali ke Kolom 1 terasa halus dan menyambung).
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```

## 2. Walk — BERJALAN (walk)

**Save image as:** `public/sprites/archer/walk.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi BERJALAN (walk).

Instruksi khusus tambahan: langkah ringan lincah ala pemburu clockwork dengan jubah biru dongker asimetris terayun halus, busur mekanis kuningan-gading beroda gigi pirus dipegang rendah siap bidik, dan elang mekanis mungil bertengger erat di bahu/lengan dalam batas sel.

Aturan wajib:
- Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), setiap sel memiliki dimensi yang sama.
- Ukuran, proporsi tubuh, dan titik pivot karakter harus konsisten, sejajar rapi di tengah setiap sel.
- 1 baris = 1 arah hadap (POV) yang TERKUNCI SAMA di ke-4 kolomnya (JANGAN memutar arah hadap karakter ke samping/belakang antar frame dalam satu baris, termasuk saat melakukan serangan atau gerakan dinamis).
- 4 kolom mewakili 4 frame animasi secara berurutan dari kiri ke kanan.
- Animasi di 4 kolom:
  - Kolom 1: kaki kiri melangkah ke depan.
  - Kolom 2: transisi gerakan langkah.
  - Kolom 3: kaki kanan melangkah ke depan.
  - Kolom 4: transisi kembali menuju frame pertama.
- Gerakan kaki harus terlihat jelas di setiap arah hadap.
- Pakaian, rambut, jubah, dan aksesori bergerak natural mengikuti langkah apabila tersedia.
- Senjata atau perlengkapan tetap dipegang dengan tenang di posisi siap dan TIDAK menyerang.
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

## 3. Run — BERLARI (run)

**Save image as:** `public/sprites/archer/run.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi BERLARI (run).

Instruksi khusus tambahan: berlari cepat gesit condong ke depan, jubah bahu biru dongker berlis emas berkibar dinamis, busur mekanis ditarik sejajar sisi tubuh, dan elang mekanis mungil mengepak rapat di dekat bahu dalam batas sel.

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

## 4. Attack — SERANGAN (attack)

**Save image as:** `public/sprites/archer/attack.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi SERANGAN (attack).

Detail serangan: Menarik tali busur mekanis kuningan-gading dengan roda gigi ether pirus berpendar terang dan melepaskan anak panah cepat berjejak cahaya pirus pucat dan rune roda gigi emas antik (tanpa mengecilkan tubuh karakter).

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
  - Kolom 1: ancang-ancang atau persiapan serangan yang sesuai dengan jenis senjata atau gaya serangan pada detail serangan.
  - Kolom 2: melakukan serangan utama secara tegas disertai efek visual sesuai deskripsi pengguna.
  - Kolom 3: gerakan lanjutan setelah serangan (follow-through) dengan sisa efek visual yang mulai memudar.
  - Kolom 4: kembali ke posisi siaga seperti gambar idle referensi.
- Sesuaikan seluruh gerakan pada 4 kolom secara penuh dengan detail serangan pengguna tanpa menambahkan gerakan yang bertentangan dengan deskripsi.
- Arah serangan dan efek visual wajib mengikuti arah hadap karakter pada masing-masing baris.
- Pertahankan anatomi tangan, postur tubuh, serta posisi senjata atau bagian tubuh penyerang secara konsisten.
- Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.
- Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.
- Efek serangan dan ayunan senjata tidak boleh keluar dari batas sel masing-masing.
- Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.
- Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).
- Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.
- Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.
```

## 5. Skill — SKILL (skill)

**Save image as:** `public/sprites/archer/skill.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi SKILL (skill).

Detail skill: Clockwork Gale & Falcon Piercing Shot: memutar roda gigi ether pirus pada busur mekanis hingga memancarkan pusaran angin clockwork emas-pirus kompak dan melesatkan tembakan panah penembus bercahaya emas-pirus bersama sambaran elang mekanis mungil di dalam batas sel.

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

## 6. Defend — BERTAHAN (defend)

**Save image as:** `public/sprites/archer/defend.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi BERTAHAN (defend).

Instruksi khusus tambahan: kuda-kuda rendah sigap menyilangkan busur mekanis kuningan-gading di depan dada dengan kilau perisai roda gigi pirus pucat sementara elang mekanis merapat di bahu.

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

## 7. Hurt — TERKENA SERANGAN (hurt)

**Save image as:** `public/sprites/archer/hurt.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi TERKENA SERANGAN (hurt).

Instruksi khusus tambahan: tersentak mundur singkat dengan bahu terangkat saat terkena serangan sambil tetap menggenggam busur mekanis dan elang mekanis mungil ikut mengepak kaget rapat di dekat bahu.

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

## 8. Death — KEMATIAN (death)

**Save image as:** `public/sprites/archer/death.png`

```text
Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi KEMATIAN (death).

Instruksi khusus tambahan: terhuyung mundur lalu jatuh tumbang miring/tengkurap ke tanah dengan jubah biru dongker terhampar, busur mekanis kuningan-gading terlepas di samping tangan, dan elang mekanis mungil melayang/hinggap rendah di samping tubuh di dalam batas sel.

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
