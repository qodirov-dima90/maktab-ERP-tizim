# MaktabOS — Joylashtirish (Deploy) va Ishga Tushirish Yo'riqnomasi

Ushbu qo'llanma tizimni **1) Xalqaro bulutda tez test qilish (Vercel + Render)** va **2) O'zbekiston VPS/Cloud serveriga production ko'chirish (Qonunchilikka muvofiq)** hamda **Telegram Bot** va **Turniket Edge Agent** ni ulash bo'yicha to'liq qadamlarni o'z ichiga oladi.

---

## 1. Xalqaro Bulutda Tez Test (Vercel + Render)

### A. Render (PostgreSQL + NestJS API + Python OR-Tools Solver)
1. [render.com](https://render.com) ga kiring va GitHub repozitoriyasini (`qodirov-dima90/maktab-ERP-tizim`) ulang.
2. **New → Blueprint** ni tanlang — `render.yaml` avtomatik ravishda 3 ta **bepul (`free`)** servis yaratadi:
   - `maktabos-postgres` (PostgreSQL 16)
   - `maktabos-api` (NestJS backend, `/api/health` health check)
   - `maktabos-solver` (Python FastAPI + Google OR-Tools CP-SAT, `/health` health check)
3. **Shell shart emas:** `AUTO_DB_INIT=true` o'zgaruvchisi tufayli `maktabos-api` birinchi ishga tushganda avtomatik ravishda `prisma db push --skip-generate` va (agar baza bo'sh bo'lsa) `seed` ni bajaradi.
4. Agar Render `maktabos-solver` nomiga qo'shimcha suffix qo'shsa, `maktabos-api` ichidagi `TIMETABLE_SOLVER_URL` qiymatini solverning haqiqiy URL manziliga yangilang.

### B. Vercel (Next.js Veb/PWA + Telegram Mini App)
1. [vercel.com](https://vercel.com) da repozitoriyani import qiling.
2. **Root Directory** sifatida `apps/web` ni belgilang (`apps/web/vercel.json` avtomatik ishlaydi).
3. Environment Variable qo'shing:
   - `NEXT_PUBLIC_API_URL` = `https://<sizning-api>.onrender.com/api`
4. `NEXT_PUBLIC_API_URL` ni saqlagach, **Deployments → Redeploy** tugmasini bosing (chunki `NEXT_PUBLIC_*` o'zgaruvchilar build paytida qo'shiladi).
5. Vercel URL manzili Render'dagi `maktabos-api` ning `CORS_ORIGINS` o'zgaruvchisida mavjudligini tekshiring (boshqa domen ishlatsangiz vergul bilan qo'shing).

---

## 2. O'zbekiston VPS Serverida Production Deploy (Eskiz Cloud / UzCloud / Billur)

> **Muhim:** O'zR "Shaxsga doir ma'lumotlar to'g'risida"gi qonuni (27-1-modda) talabiga ko'ra, real maktab o'quvchilari va ota-onalari ma'lumotlari O'zbekiston hududidagi serverda saqlanishi shart.

1. Ubuntu 24.04 VPS (8 vCPU, 16 GB RAM, NVMe) da Docker o'rnating.
2. Repozitoriyani klonlang va `.env` faylini to'ldiring:
   ```bash
   git clone https://github.com/qodirov-dima90/maktab-ERP-tizim.git
   cd maktab-ERP-tizim
   cp .env.example .env
   # .env ichida JWT_SECRET, POSTGRES_PASSWORD, CORS_ORIGINS, TELEGRAM_BOT_TOKEN ni kiriting
   ```
3. Barcha servislarni ishga tushiring:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   docker compose -f docker-compose.prod.yml exec api pnpm db:push
   docker compose -f docker-compose.prod.yml exec api pnpm db:seed
   ```
4. `Caddyfile` da `api.maktab.uz` -> `api:4000`, `*.maktab.uz` -> `web:3000` ko'rsating (wildcard SSL avtomatik olinadi).

---

## 3. Telegram Bot & Mini App Ulash (`@BotFather`)

1. Telegramda `@BotFather` ga `/newbot` yuboring va tokenni `.env` dagi `TELEGRAM_BOT_TOKEN` ga qo'ying.
2. Webhook o'rnating:
   ```bash
   curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
     -d "url=https://api.maktab.uz/api/telegram/webhook"
   ```
3. `@BotFather` → **Bot Settings → Menu Button → Configure menu button** orqali Mini App URL ni kiriting:
   `https://app.maktab.uz/tg`

---

## 4. Maktab Turniket Edge Agentini Ishga Tushirish (Hikvision / ZKTeco)

Maktab ichidagi kichik kompyuterda (yoki lokal Docker'da) internet uzilsa ham ma'lumotlarni saqlab turuvchi agentni ishga tushiring:

```bash
API_URL=https://api.maktab.uz/api/turnstile/ingest \
AGENT_TOKEN=<school_token> \
EDGE_PORT=8787 \
node services/turnstile-edge-agent/agent.mjs
```

Turniket qurilmasining Webhook URL manzilini `http://<mini-pc-ip>:8787/tap` ga yo'naltiring.
