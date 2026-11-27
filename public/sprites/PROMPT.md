# UI
npm run generate:prompt

# Idle (MASTER REFERENCE — value wajib)
npm run generate:prompt -- idle "Ksatria muda zirah perak, helm berjambul merah, jubah merah, memegang pedang dan perisai"

# Walk & Run (value opsional)
npm run generate:prompt -- walk
npm run generate:prompt -- walk "langkah berat zirah besi dengan jubah terayun"
npm run generate:prompt -- run

# Attack (universal untuk berbagai senjata — value wajib)
npm run generate:prompt -- attack "Tebasan pedang horizontal dengan efek kilatan cahaya biru putih (pixel smear arc)"
npm run generate:prompt -- attack "Menarik tali busur dan melepaskan anak panah bercahaya hijau"

# Skill (value wajib)
npm run generate:prompt -- skill "Mengeluarkan bola api dengan efek partikel merah dan oranye"

# Defend, Hurt, Death (value opsional)
npm run generate:prompt -- defend
npm run generate:prompt -- hurt
npm run generate:prompt -- death

# Otomatis salin ke clipboard / tampilkan bantuan
npm run generate:prompt -- attack "Serangan kedua belati dengan percikan ungu" --copy
npm run generate:prompt -- --help

# keterangan size

| Input `--size` | Dimensi per Sel | Total Kanvas (4×8) | Keterangan |
| --- | --- | --- | --- |
| (kosong) / `default` / `normal` | Standar (default) | Standar | Sama persis seperti sebelumnya |
| `large` / `miniboss` | `96×96` px | `384×768` px | Karakter besar / mini-boss |
| `boss` | `128×128` px | `512×1024` px | Boss besar (selaras dengan `gen:char --size=128`) |
| `giant` / `colossal` | `256×256` px | `1024×2048` px | Boss raksasa |
| Angka / `WxH` (`16`–`1024` px) | Mis. `128×128` atau `256×192` | Otomatis `(W×4) × (H×8)` | Custom sesuai kebutuhan boss |

# Default karakter biasa (tanpa --size)
npm run generate:prompt -- idle "Ksatria muda zirah perak, helm berjambul merah, jubah merah, memegang pedang dan perisai"

# Boss besar pakai preset (128x128 per sel -> 512x1024)
npm run generate:prompt -- idle "Orc Warlord raksasa bertanduk, zirah hitam berduri, jubah ungu, memegang kapak perang raksasa" --size=boss

# Boss attack pakai ukuran custom (256x192 per sel -> 1024x1536)
npm run generate:prompt -- attack "Hantaman kapak perang raksasa dengan gelombang kejut api merah" --size=256x192

# Mode interaktif (tekan Enter saat ditanya ukuran untuk default, atau ketik boss / 128 / giant)
npm run generate:prompt