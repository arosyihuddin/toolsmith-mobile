# Toolsmith Mobile

Aplikasi Android/iOS yang menjadi console Toolsmith versi mobile, dibuat dengan
Expo (React Native + TypeScript). App ini berdiri sendiri: daftar instance dan
token runtime disimpan di perangkat, lalu app bicara langsung ke Toolsmith MCP
runtime (`/api/*`). Tidak ada server `toolsmith-console` di tengahnya.

## Instance dan token

- Setiap instance berisi nama, alamat runtime (misalnya `100.100.199.119:48766`),
  dan token API runtime (`security.api_token` / `TOOLSMITH_API_TOKEN`).
- Semua disimpan di `expo-secure-store` (iOS Keychain / Android Keystore). Token
  tiap instance punya entri sendiri dan tidak pernah ditampilkan lagi.
- Sebelum disimpan, app memverifikasi alamat dan token lewat `GET /api/dashboard`.
- Opsional: kunci biometrik (menu Lainnya).

## Koneksi lewat Tailscale

Isi alamat dengan IP Tailscale + port runtime. Kalau tanpa skema, IP Tailscale
(100.64.0.0/10) dan IP LAN otomatis memakai `http://`, karena lalu lintas
Tailscale sudah dienkripsi WireGuard. HTTP biasa ditolak untuk alamat publik.
`https://<mesin>.<tailnet>.ts.net` (lewat `tailscale serve`) juga bisa dipakai.

## Kode bersama dengan console

`src/shared/{types,api,workspace-path,tool-labels,terminal-themes}.ts` disalin dari
`toolsmith-console/src` (dan xterm.js dibundel ke `src/terminal/xterm-assets.ts`) oleh:

    bun run sync

Jangan edit file itu di sini. `src/shared/http.ts` dan `src/shared/runtime-url.ts`
adalah versi mobile dengan export yang sama.

## Menjalankan

    bun install
    bun x tsc --noEmit                         # type-check
    bun x expo prebuild -p android             # generate folder android/
    cd android && ./gradlew assembleRelease    # APK di android/app/build/outputs/apk/release/
    adb install -r android/app/build/outputs/apk/release/app-release.apk

Build release memakai debug keystore bawaan dan hanya untuk tes, bukan untuk Play Store.
Untuk iOS, pakai EAS Build (`bun x eas build -p ios`) karena build lokal butuh Mac.

## Fitur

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
  MCP 0.9.3 dan TailRemote 2.5.1 atau lebih baru; runtime yang lebih lama memakai
  alamat tailnet TailRemote (Tailscale di HP harus aktif).

## Logo

`assets/brand/logo.svg` sama dengan `toolsmith-console/public/favicon.svg`. Ikon app,
adaptive icon Android (latar, depan, monokrom), dan splash dibuat dari SVG di
`assets/brand/` dengan `rsvg-convert -w 1024 -h 1024`.

## Lisensi

Toolsmith Mobile berlisensi [Apache License 2.0](LICENSE). Lihat juga [NOTICE](NOTICE): layar Remote Desktop membuka viewer [TailRemote](https://github.com/LewisOrton/tailremote) (AGPL-3.0), program terpisah yang terpasang di komputer pengguna. App hanya menambahkan skrip kecil untuk scroll satu jari; TailRemote tidak diubah atau ikut dibundel. Kode dan font pihak ketiga yang dibundel ke app (xterm.js, font Meslo) beserta lisensinya ada di [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).
