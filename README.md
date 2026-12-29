# MaktabOS — Ko'p Maktabli (SaaS) Maktab ERP + LMS Platformasi

Zamonaviy xususiy va xalqaro maktablar uchun **Multi-tenant SaaS** arxitekturasida qurilgan to'liq **ERP + LMS** tizimi.

## Loyiha Tuzilmasi (TypeScript Monorepo)

- `apps/web` — **Next.js 15 (PWA + Telegram Mini App)**: 4 til (`O'zbek lotin`, `Ўзбек кирилл`, `Русский`, `English`), Yorug'/Tungi/Tizim rejimi, rolga mos rangli interfeys, klaviaturali Sinf jurnali, Bola ekrani (0–4 sinf).
- `apps/api` — **NestJS (Modular Monolith)**: Multi-tenant `schoolId` izolyatsiyasi, JWT + ko'p-rolli RBAC (CRUD + shaxsiy cheklovlar), 00:00 jurnal qulflash + AuditLog, Telegram Bot & Mini App HMAC-SHA256 avtorizatsiyasi.
- `packages/db` — **Prisma ORM + PostgreSQL 16**: Barcha **22 ta modul** (Akademik, LMS, Gamifikatsiya, Moliya/Payme/Click, Qabul CRM, HR/Oylik, Turniket, Oshxona/Ombor, Kutubxona, Menejer vazifalari) uchun tayyor sxema va demo seed skripti.
- `packages/shared` — Umumiy TypeScript tiplari, RBAC ruxsat kodlari, O'zbekiston **Bilim sifati %** va **O'TM %** hisoblash funksiyalari.
- `services/timetable-solver` — **Python + Google OR-Tools (CP-SAT)** avtomatik dars jadvali servisi (2-bosqich).

## Tezkor Ishga Tushirish

```bash
# 1. Muhit o'zgaruvchilarini sozlash
cp .env.example .env

# 2. PostgreSQL 16, Redis 7 va MinIO ni Docker orqali ishga tushirish
docker compose up -d

# 3. Paketlarni o'rnatish va Prisma bazasini tayyorlash
pnpm install
pnpm db:generate
pnpm db:push
pnpm db:seed

# 4. Veb (3000) va API (4000) serverlarini ishga tushirish
pnpm dev
```

## Demo Hisoblar (parol: `Demo1234!`)

- `platform.admin` — Platforma Super-Admin
- `director` — Maktab Rahbariyati
- `ustoz` — Ustoz (Alieva Dilnoza)
- `otaona` — Ota-ona (Karimova Nodira)
- `oquvchi` — O'quvchi 5-A (Karimova Sevara)
