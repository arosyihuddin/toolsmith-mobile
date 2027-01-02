<p align="center">
  <img src="assets/brand/logo.svg" width="88" height="88" alt="Logo Toolsmith">
</p>

<h1 align="center">Toolsmith Mobile</h1>

<p align="center">
  Console <a href="https://github.com/arosyihuddin/toolsmith-mcp">Toolsmith</a> di HP Android dan iPhone.<br>
  Setujui permintaan agent AI, atur izin tool, buka file, terminal, dan layar komputer dari mana saja.
</p>

<p align="center">
  <a href="https://github.com/arosyihuddin/toolsmith-mobile/releases/latest"><img src="https://img.shields.io/github/v/release/arosyihuddin/toolsmith-mobile?label=rilis" alt="Rilis terbaru"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/lisensi-Apache--2.0-blue" alt="Lisensi: Apache-2.0"></a>
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20iOS-informational" alt="Android dan iOS">
</p>

<p align="center">
  <a href="#mulai-dalam-5-menit">Mulai</a> ·
  <a href="#yang-bisa-dilakukan">Fitur</a> ·
  <a href="#tanya-jawab">Tanya jawab</a> ·
  <a href="#untuk-developer">Developer</a> ·
  <a href="https://github.com/arosyihuddin/toolsmith-mcp">Toolsmith MCP</a> ·
  <a href="https://github.com/arosyihuddin/toolsmith-console">Console</a>
</p>

---

<p align="center">
  <img src="docs/images/screens.png" alt="Layar Overview (terang dan gelap), Tools, dan More" width="860">
</p>

## Apa ini?

[Toolsmith](https://github.com/arosyihuddin/toolsmith-mcp) adalah server MCP yang dipasang di komputer Anda. Agent AI seperti Claude atau Codex memakainya untuk membaca file, menjalankan perintah, dan mengendalikan browser, dengan izin yang Anda tentukan. Kalau sebuah tool diatur **Tanya dulu**, agent menunggu sampai Anda menyetujuinya.

Toolsmith Mobile membawa console itu ke HP. App ini langsung bicara ke Toolsmith di komputer Anda, tanpa server lain di tengahnya. Tampilannya bergaya iOS, di iPhone maupun Android, dengan tema terang dan gelap, dalam bahasa Indonesia dan Inggris.

## Mulai dalam 5 menit

### Yang perlu disiapkan

- Toolsmith sudah terpasang dan berjalan di komputer. Kalau belum, ikuti [panduan cepat Toolsmith](https://github.com/arosyihuddin/toolsmith-mcp#quick-start).
- **API token** Toolsmith: buka dashboard Toolsmith di komputer, lalu **API token → Tampilkan**.
- HP bisa menjangkau komputer itu. Cara paling mudah dan aman: [Tailscale](https://tailscale.com) di komputer dan di HP, dengan akun yang sama.

### 1. Buka Toolsmith untuk HP

Secara bawaan Toolsmith hanya bisa diakses dari komputer itu sendiri. Di komputer, jalankan:

```sh
tailscale serve --bg 48765
```

Perintah itu memberi alamat HTTPS seperti `https://nama-komputer.nama-tailnet.ts.net`. Alamat ini hanya bisa dibuka dari perangkat di tailnet Anda.

Cara lain: isi `server.host: 0.0.0.0` di `~/.toolsmith/config/config.yml`, jalankan `toolsmith restart`, lalu pakai IP Tailscale komputer (misalnya `100.x.y.z:48765`).

### 2. Pasang app

- **Android:** unduh `toolsmith-mobile-<versi>-arm64.apk` dari [rilis terbaru](https://github.com/arosyihuddin/toolsmith-mobile/releases/latest), buka filenya, dan izinkan pemasangan dari sumber tidak dikenal kalau diminta. Versi baru bisa dipasang langsung di atas versi lama; data Anda tetap ada.
- **iPhone/iPad:** belum ada di App Store. Build sendiri dengan EAS Build, lihat [Untuk developer](#untuk-developer).

### 3. Tambahkan komputer Anda

1. Buka app. Isi **Nama** (bebas, misalnya `PC Rumah`).
2. Isi **Alamat runtime** dengan alamat dari langkah 1.
3. Tempel **Token API**.
4. Ketuk **Hubungkan**. App mengecek alamat dan token sebelum menyimpan.

Token disimpan terenkripsi di HP (iOS Keychain / Android Keystore) dan tidak pernah ditampilkan lagi. Untuk lebih aman, nyalakan **Kunci biometrik** di **More**.

### 4. Nyalakan notifikasi approval (Android)

Di **More → Notifikasi approval**, nyalakan supaya permintaan approval muncul sebagai notifikasi HP walau app ditutup, lengkap dengan tombol **Izinkan** dan **Tolak**.

## Yang bisa dilakukan

- **Overview:** permintaan yang menunggu persetujuan, aktivitas tool terakhir, proyek, dan pemakaian CPU, RAM, GPU.
- **Approvals:** lihat argumen persis yang ingin dijalankan agent, lalu izinkan atau tolak. Permintaan baru juga muncul sebagai pop-up di layar mana pun.
- **Tools:** atur tiap tool: selalu izinkan, tanya dulu, atau blokir.
- **Proyek dan Skill:** ringkasan, serah terima, todo, dan catatan yang dibagikan antar agent.
- **Files dan Editor:** jelajahi folder, lihat perubahan git, pratinjau gambar, unduh file, dan edit kode dengan editor bergaya VS Code (mode Vim tersedia).
- **Terminal:** terminal sungguhan dengan baris tombol Esc, Tab, Ctrl.
- **Remote Desktop:** lihat dan kendalikan layar komputer lewat [TailRemote](https://github.com/LewisOrton/tailremote). Tampilannya lewat Toolsmith, jadi HP tidak perlu Tailscale untuk layar ini.
- **Lainnya:** Upstream MCP, Akun browser, Logs, Tunnels, Processes, Favorites, dan beberapa komputer sekaligus.

<p align="center">
  <img src="docs/images/projects.png" alt="Layar Proyek" width="260">
</p>

## Tanya jawab

**"Tidak bisa terhubung" saat menambahkan komputer.** Pastikan Toolsmith berjalan (`toolsmith status` di komputer), Tailscale aktif di HP dan komputer, dan alamatnya bisa dibuka dari browser HP.

**HTTP ditolak.** Untuk alamat publik app hanya menerima HTTPS. Alamat tanpa `https://` hanya diterima untuk IP Tailscale (`100.64.0.0/10`) dan IP jaringan lokal, karena lalu lintas Tailscale sudah terenkripsi.

**Token saya diganti di komputer.** Buka **More → Instance**, pilih komputernya, lalu tempel token baru.

**Remote Desktop error "Make sure Tailscale is on".** Perbarui Toolsmith di komputer ke versi 0.10.0 atau lebih baru (`toolsmith update`). Versi lama belum bisa meneruskan layar lewat Toolsmith, sehingga app memakai alamat Tailscale TailRemote secara langsung.

**Notifikasi approval tidak muncul.** Izinkan notifikasi untuk Toolsmith dan matikan optimasi baterai untuk app ini; app menawarkannya saat fitur dinyalakan.

---

## Untuk developer

### Instance dan token

- Setiap instance berisi nama, alamat runtime (misalnya `100.100.199.119:48765`),
  dan token API runtime (`security.api_token` / `TOOLSMITH_API_TOKEN`).
- Semua disimpan di `expo-secure-store` (iOS Keychain / Android Keystore). Token
  tiap instance punya entri sendiri dan tidak pernah ditampilkan lagi.
- Sebelum disimpan, app memverifikasi alamat dan token lewat `GET /api/dashboard`.
- Opsional: kunci biometrik (menu Lainnya).

### Koneksi lewat Tailscale

Isi alamat dengan IP Tailscale + port runtime. Kalau tanpa skema, IP Tailscale
(100.64.0.0/10) dan IP LAN otomatis memakai `http://`, karena lalu lintas
Tailscale sudah dienkripsi WireGuard. HTTP biasa ditolak untuk alamat publik.
`https://<mesin>.<tailnet>.ts.net` (lewat `tailscale serve`) juga bisa dipakai.

### Kode bersama dengan console

`src/shared/{types,api,workspace-path,tool-labels,terminal-themes}.ts` disalin dari
`toolsmith-console/src` (dan xterm.js dibundel ke `src/terminal/xterm-assets.ts`) oleh:

    bun run sync

Jangan edit file itu di sini. `src/shared/http.ts` dan `src/shared/runtime-url.ts`
adalah versi mobile dengan export yang sama.

### Build dari source

    bun install
    bun x tsc --noEmit                         # type-check
    bun x expo prebuild -p android             # generate folder android/
    cd android && ./gradlew assembleRelease    # APK di android/app/build/outputs/apk/release/
    adb install -r android/app/build/outputs/apk/release/app-release.apk

Build release memakai debug keystore bawaan dan hanya untuk tes, bukan untuk Play Store.
Versi APK (versionName dan versionCode) dibaca dari `app.json` saat build lewat
plugin `plugins/with-app-json-version.js`, jadi untuk rilis cukup naikkan `version`
dan `android.versionCode` di `app.json` (serta `version` di `package.json`).
Untuk iOS, pakai EAS Build (`bun x eas build -p ios`) karena build lokal butuh Mac.

### Fitur lengkap

Sama dengan console web: Overview (dengan approval yang menunggu), Approvals,
Tools (exposure, izin, rule kustom, kebijakan default, whitelist sudo di `sudo_exec`),
Upstream MCP, Akun browser, Logs, Files (gaya iOS Files, + diff git, pratinjau gambar,
unduh), Favorites, Proyek, Skill, Terminal, Tunnels, Processes, Remote Desktop, dan Profil.

- Editor bergaya VS Code: activity bar (Explorer, Search, Source Control, Terminal),
  tab, breadcrumb, status bar, warna Dark+/Light+, dan mode Vim (`@replit/codemirror-vim`,
  `:w`/`:q`/`:wq`/`:wa`/`:qa`, `jk`/`jj` untuk Esc, key bar dan daftar shortcut).
- Approval baru muncul sebagai modal di halaman mana pun, plus lonceng notifikasi.
- Notifikasi approval saat app ditutup (Android): `modules/approval-watcher` adalah
  foreground service yang memantau `/api/approvals` dan menampilkan notifikasi dengan
  tombol Izinkan/Tolak. Token disimpan terenkripsi dengan kunci Android Keystore.
  Aktifkan di Lainnya → Pengaturan → Notifikasi approval.
- Editor, Terminal, dan Files tampil layar penuh (tanpa tab bar bawah).
- Dua bahasa: Indonesia dan English (Lainnya → Pengaturan → Bahasa; bawaan mengikuti
  bahasa HP). Teks UI ditulis dalam bahasa Indonesia; terjemahan Inggris ada di
  `src/i18n/en.ts` (entri persis + pola untuk teks berisi angka/nama).

Catatan:
- Terminal: websocket dibuka dari sisi native (bisa mengirim header token), xterm.js
  di WebView untuk tampilan, dan ketikan lewat input native tersembunyi (ketuk layar
  terminal untuk mengetik). Font: MesloLGS Nerd Font Mono v3 (Apache-2.0) di
  `assets/fonts/`, dibundel lewat plugin `expo-font`.
  xterm dibundel ke app (`src/terminal/xterm-assets.ts`), jadi tidak butuh internet.
- Remote Desktop: viewer dibuka lewat runtime Toolsmith, sama seperti di console,
  jadi HP tidak perlu Tailscale. App meminta tiket sekali pakai ke runtime (dengan
  token API), lalu WebView membuka viewer dengan tiket itu dan runtime menukarnya
  dengan cookie khusus viewer; token tidak pernah masuk WebView. Butuh Toolsmith
  MCP 0.10.0 dan TailRemote 2.5.1 atau lebih baru; runtime yang lebih lama memakai
  alamat tailnet TailRemote (Tailscale di HP harus aktif).

### Logo

`assets/brand/logo.svg` memakai acuan clay `toolsmith-console-public/assets/toolsmith-logo-clay.svg`.
Ikon app memakai tile clay full-bleed; adaptive icon Android memakai latar gradient,
anvil enamel di safe-zone, dan siluet monokrom. Splash memakai logo transparan.
Seluruh PNG 1024×1024 dirender dari SVG di `assets/brand/` dengan
`rsvg-convert -w 1024 -h 1024`.

## Lisensi

Toolsmith Mobile berlisensi [Apache License 2.0](LICENSE). Lihat juga [NOTICE](NOTICE): layar Remote Desktop membuka viewer [TailRemote](https://github.com/LewisOrton/tailremote) (AGPL-3.0), program terpisah yang terpasang di komputer pengguna. App hanya menambahkan skrip kecil untuk scroll satu jari; TailRemote tidak diubah atau ikut dibundel. Kode dan font pihak ketiga yang dibundel ke app (xterm.js, font Meslo, font Inter) beserta lisensinya ada di [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).
