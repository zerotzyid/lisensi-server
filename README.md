# Atrium License Server

License server (Express) untuk tema Atrium Pterodactyl. Siap deploy ke Vercel.

## UI Admin
Buka `/admin` (mis. `https://lisensi-server.vercel.app/admin`):
- Masukkan Admin Token (disimpan di localStorage).
- Buat lisensi (domain, kedaluwarsa, catatan) → token siap disalin.
- Lihat daftar & revoke lisensi.

## Endpoint
- `GET /` — status.
- `POST /api/license/activate` — `{ token, domain }` → `{ valid, reason?, exp? }`.
- `POST /api/license/validate` — `{ token, domain }` → `{ valid, reason?, exp? }`.
- `POST /api/license/create` (admin) — `{ sub, exp, note }` → `{ valid, token }`.
- `POST /api/license/revoke` (admin) — `{ sub }`.
- `GET /api/license/list` (admin).

Header admin: `x-admin-token: <ADMIN_TOKEN>` atau `Authorization: Bearer <ADMIN_TOKEN>`.

## Deploy ke Vercel
1. Push repo ini ke GitHub.
2. Import ke Vercel (New Project → pilih repo).
3. Set Environment Variables:
   - `LICENSE_SECRET` (sama dengan `config/theme.php -> license.secret` di panel)
   - `ADMIN_TOKEN`
   - `REQUIRE_DOMAIN=true`
   - (opsional) `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
4. Deploy. URL: `https://<project>.vercel.app`.

## Lokal
```bash
npm install
cp .env.example .env   # isi LICENSE_SECRET & ADMIN_TOKEN
npm start
```

## Buat token
```bash
curl -X POST https://<vercel>/api/license/create \
  -H "x-admin-token: $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"sub":"sgp-1.smasnug.web.id","exp":1790000000,"note":"user A"}'
```
Salin `token` ke panel (Admin > Settings > License atau halaman `/lisensi`).

## Integrasi panel
Set di `.env` panel:
```
LICENSE_SERVER_URL=https://<vercel>
LICENSE_BIND_DOMAIN=true
LICENSE_GRACE_DAYS=7
```
Token wajib memuat `sub` = domain panel (hostname `APP_URL`).

## Catatan
- Tanpa Upstash, storage in-memory (per instance Vercel) — cukup untuk validasi, tapi daftar/list bisa tidak konsisten antar instance. Pakai Upstash untuk persistensi.
- `LICENSE_SECRET` harus identik dengan panel agar tanda tangan cocok.