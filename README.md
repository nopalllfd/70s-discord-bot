# 70s Discord Bot

## Giveaway

Gunakan `/giveaway config` dengan izin Manage Server untuk memilih channel dan role pemenang. Setup lokal sudah memilih channel giveaway dan role Giveaway Winner. Jalankan `npm run deploy:commands` setelah perubahan command. Bot memerlukan izin mengirim pesan, membuat thread, dan mengelola role. Role bot harus berada di atas role pemenang.

Gunakan `/giveaway create` dengan nama, deskripsi, jumlah pemenang, dan durasi seperti `30m`, `2h`, atau `3d`. Command lain tersedia melalui `/giveaway list`, `info`, `edit`, `end`, `cancel`, `reroll`, dan `participants`. Pengelola server dan role Management yang digunakan bot dapat mengelola giveaway.

Untuk info, edit, end, cancel, reroll, dan participants, pilih nama giveaway melalui dropdown. Form edit muncul setelah giveaway dipilih.

Bot memakai PostgreSQL jika `DATABASE_URL` diisi. Untuk lokal tanpa PostgreSQL, data tersimpan di `data/giveaways.sqlite`. Untuk Docker, isi `POSTGRES_PASSWORD` dan jalankan `docker compose up -d --build`. Jalankan satu instance bot untuk setiap database agar pengumuman tidak ganda. Data konfigurasi bot dan ledger lokal perlu disalin ke volume bot saat migrasi ke Docker.

Bot Discord menggunakan Node.js, TypeScript, dan discord.js. Command awal: `/ping`.

Bot juga mengelola verifikasi Civil, approach, panel Management, welcome dan goodbye, jumlah anggota, serta thread gallery. Intents **Server Members** dan **Message Content** diperlukan di Discord Developer Portal.

Di Management tersedia panel approach, panel member untuk moderasi dan surname, panel rank untuk naik atau turun satu tingkat, serta chat management. Perubahan rank dicatat di `📈︱log．rank`.

Tools berisi informasi dan channel bypass tautan melalui `/resolve-link`. Hasilnya tampil untuk semua orang di channel. Isi `ZAPI_API_KEY` di `.env` untuk API Zapi. Modding berisi tombol **Upload Mod** dan forum Graphics, Vehicles, Weapons game, Skins, Maps, Sounds, dan Others. Pilih kategori, lalu isi file dan deskripsi di form. File mod dilampirkan ke post forum.

Cash Flow memakai channel `💰︱cash．flow` dan Storage memakai `📦︱storage`. Treasurer dan Management dapat mencatat Cash atau Component masuk/keluar lewat `/addcash`, `/takecash`, `/addcompo`, `/takecompo`. Isi jumlah, Dari/Oleh, tanggal opsional dalam format DD-MM-YYYY, dan alasan opsional. Data transaksi tersimpan di `data/finance.json`, dan saldo Storage diperbarui otomatis.

Storage juga mencatat Steroid, Marijuana, dan Weapon. Gunakan `/addst` dan `/takest`, `/addmj` dan `/takemj`, atau `/addweap` dan `/takeweap` di channel Storage. Pengambilan ditolak jika stok tidak cukup.

Pengaturan dan status approach tersimpan di `data/settings.json`. Jalankan `npm run dev` untuk bot aktif. `npm run deploy:commands` diperlukan setelah definisi slash command berubah. Skrip `setup:server` dan `publish:panels` dipakai saat pemasangan awal. Menjalankan `publish:panels` ulang akan menambah pesan panel baru.

## Setup

1. Gunakan Node.js 22.12 atau lebih baru (disarankan versi LTS) dan jalankan `npm install`.
2. Reset token yang pernah dibagikan melalui Discord Developer Portal → aplikasi bot → Bot → Reset Token.
3. Isi `DISCORD_TOKEN` di `.env` dengan token baru. Jangan kirim token melalui chat atau commit ke Git. Jika `.env` belum tersedia, salin `.env.example`.
4. Di Developer Portal → OAuth2 → URL Generator, pilih scope `bot` dan `applications.commands`, lalu undang bot ke server `1587402127389495351`. Setup dasar ini tidak memerlukan permission Administrator atau privileged intents.
5. Jalankan `npm run deploy:commands` untuk mendaftarkan command guild. Script ini mengganti daftar command guild aplikasi dengan definisi di `src/commands.ts`; jalankan kembali saat definisi berubah.
6. Jalankan `npm run dev`, lalu gunakan `/ping` di server.

Application ID diambil otomatis dari Discord menggunakan token, sehingga tidak perlu diisi terpisah.

## Perintah

- `npm run dev`: jalankan dengan reload otomatis.
- `npm run typecheck`: cek TypeScript.
- `npm run build`: compile ke `dist/`.
- `npm start`: jalankan hasil build.

Bot berjalan selama proses Node aktif. Untuk online 24 jam, jalankan di hosting atau VPS.
