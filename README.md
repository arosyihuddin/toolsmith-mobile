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

Sama dengan console web: Overview, Approvals (badge di tab), Tools (exposure, izin,
rule kustom, kebijakan default, whitelist sudo di `sudo_exec`), Upstream MCP, Akun
browser, Logs, Files (+ editor, diff git, pratinjau gambar, unduh), Favorites,
Proyek (ringkasan, todo, catatan, aktivitas, dokumen repo, skill per proyek,
AGENTS.md), Skill (temukan, impor, unggah .zip/.skill, buat, edit SKILL.md),
Terminal, Tunnels, Processes, Remote Desktop, dan Profil.

Catatan:
- Terminal: websocket dibuka dari sisi native (bisa mengirim header token), xterm.js
  di WebView hanya untuk tampilan, dan ketikan lewat input native di bawahnya.
  xterm dibundel ke app (`src/terminal/xterm-assets.ts`), jadi tidak butuh internet.
- Remote Desktop: viewer dibuka lewat URL tailnet milik TailRemote, karena proxy
  viewer di runtime butuh header token di setiap request.

## Logo

`assets/brand/logo.svg` sama dengan `toolsmith-console/public/favicon.svg`. Ikon app,
adaptive icon Android (latar, depan, monokrom), dan splash dibuat dari SVG di
`assets/brand/` dengan `rsvg-convert -w 1024 -h 1024`.
