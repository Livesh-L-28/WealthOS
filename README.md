# WealthOS — Enterprise-Grade Personal Wealth Intelligence Platform

[![Architecture](https://img.shields.io/badge/Architecture-Modular_Monolith-blue?style=flat-square)](./SYSTEM_ARCHITECTURE.md)
[![Ledger](https://img.shields.io/badge/Ledger-Double--Entry_General_Ledger-emerald?style=flat-square)](./DATABASE_DESIGN.md)
[![Web](https://img.shields.io/badge/Web-Next.js_14-black?style=flat-square)](./apps/web)
[![Live Demo](https://img.shields.io/badge/Live_Web-Vercel-000000?style=flat-square)](https://wealthos-psi-khaki.vercel.app)
[![Mobile](https://img.shields.io/badge/Mobile-Expo_React_Native-indigo?style=flat-square)](./apps/mobile)
[![Android APK](https://img.shields.io/badge/Android_APK-v0.2.0_Release-10B981?style=flat-square)](./release/wealthos-release.apk)

WealthOS is a production-oriented, multi-tenant personal wealth management and financial intelligence platform. Engineered for individuals, families, and high-net-worth investors, WealthOS unites liquid bank accounts, income, spending, investment portfolios (NSE/BSE equities, mutual funds, gold, bonds, retirement schemes), physical assets, debts, and tax-critical documents into a single verifiable **double-entry general ledger**.

* **Live Web App (Vercel):** https://wealthos-psi-khaki.vercel.app

---

## 📱 Android Mobile App (Release APK)

A pre-built production Android release APK is included in the repository:

* **APK File:** [`release/wealthos-release.apk`](./release/wealthos-release.apk) (`59 MB`)
* **SHA-256 Checksum:** `e5ae0f5dee4517d366d2f75232af65d0953e2fce5290fd6c0abb1e835cd14737` (verified in [`release/SHA256SUMS.txt`](./release/SHA256SUMS.txt))

### Install on Android
1. **Via USB (ADB):**
   ```bash
   adb install -r release/wealthos-release.apk
   ```
2. **Direct Install on Phone:**
   Transfer `release/wealthos-release.apk` to your Android device, tap the file, and allow installation from this source.

---

## ✨ Working Functionalities

### 1. Authentication, Multi-Tenancy & Security
* **Registration & Login:** Argon2id password hashing, NIST SP 800-63B password policy validation, and automatic personal workspace provisioning.
* **Email OTP Login:** 6-digit OTP verification via SMTP (`SMTPEmailAdapter` supporting Gmail App Passwords, Resend, or SendGrid) with rate limiting and lockout protection.
* **Session Security:** JWT access tokens + rotating refresh tokens (RTR) with token-reuse detection, TOTP MFA, CSRF origin protection, and PostgreSQL Row-Level Security (RLS) tenant isolation.
* **Cross-Device Sync:** Offline-first SQLite/AsyncStorage on mobile with cloud ledger snapshot sync (`/api/v1/sync/ledger-state`) so logging in on a second device automatically hydrates accounts, transactions, budgets, goals, and holdings.

### 2. Double-Entry General Ledger & Cash Management
* **Immutable Accounting Core:** Balanced journal entries ($\sum \text{Debit} \equiv \sum \text{Credit}$) stored with PostgreSQL `NUMERIC(18, 4)` precision, period locks, mirror reversals, and idempotency keys.
* **Accounts & Transfers:** Savings, Current, Demat, Credit Card, and Loan accounts with transfer-neutral cash-flow tracking.

### 3. Investments, Dividends & FIFO Tax Engine
* **Portfolio Tracking:** Equities, Mutual Funds, Fixed Deposits, and Sovereign Gold Bonds with real-time market valuation and unrealized/realized P&L.
* **FIFO Cost-Basis:** First-In, First-Out lot tracking for LTCG/STCG classification, corporate actions (stock splits), and dividend TDS withholding.

### 4. Budgeting, Goals, Forecasting & India Tax Readiness
* **Budget Envelopes:** Category spend limits with threshold alerts (`HEALTHY`, `WARNING`, `EXCEEDED`).
* **Wealth Goals & Liabilities:** Milestone progress tracking, loan amortization schedules, and debt-to-asset solvency ratios.
* **India Tax Readiness:** FY/AY mapping, New vs Old Regime comparison, and capital gains schedules.

### 5. Document Intelligence, Reconciliation & AI Copilot
* **OCR Statement Ingestion:** Upload bank/broker PDFs, Excel, CSV, or receipt images; asynchronous Celery OCR extraction with a human review & approval gate.
* **AI Financial Copilot:** Natural-language queries grounded strictly in verified tenant-scoped ledger data with zero fabricated numbers.

---

## 📁 Repository Structure

```text
wealthos/
├── apps/
│   ├── web/                     # Next.js 14 Web Application
│   └── mobile/                  # Expo React Native App (iOS & Android)
├── backend/
│   ├── app/
│   │   ├── api/v1/              # Versioned REST API Routers (/api/v1)
│   │   ├── core/                # Config, DB engine, RLS, security, middleware
│   │   ├── domains/             # Modular Financial Domains
│   │   ├── infrastructure/      # S3/MinIO, Redis, Celery app
│   │   └── workers/             # Celery background tasks
│   ├── migrations/              # Alembic database migrations
│   └── tests/                   # Pytest test suite (374 tests)
├── packages/
│   ├── shared-types/            # Shared TypeScript types
│   ├── design-tokens/           # WCAG-compliant FinTech design tokens
│   └── api-client/              # Type-safe API client with token refresh
├── release/
│   ├── wealthos-release.apk     # Production Android APK (59 MB)
│   └── SHA256SUMS.txt           # Cryptographic checksums
├── vercel.json                  # Vercel deployment config for @wealthos/web
├── render.yaml                  # Render blueprint for full-stack deployment
└── README.md
```

---

## 🚀 Quickstart: Local Development

### 1. Start Backing Services & Backend API
```bash
# Start PostgreSQL, Redis, and MinIO
docker compose up -d postgres redis minio minio-init

# Run FastAPI backend (port 8000)
cd backend
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 2. Run Next.js Web Application
```bash
npm run build:packages
npm run --workspace=@wealthos/web dev
# Open http://localhost:3000
```

### 3. Run Automated Tests
```bash
# Backend (374 tests)
cd backend && .venv/bin/pytest -v

# Monorepo Web, Mobile & Shared Packages (206 tests)
npm test
npm run typecheck
```

---

## ☁️ Deployment
* **Web (Vercel):** Import the repository in [vercel.com/new](https://vercel.com/new) (auto-configured via [`vercel.json`](./vercel.json)) and set `BACKEND_API_INTERNAL_URL` to your public backend URL. See [`DEPLOY_TO_VERCEL_RENDER.md`](./DEPLOY_TO_VERCEL_RENDER.md) for details.
* **Backend (Render):** Use [`render.yaml`](./render.yaml) Blueprint to provision `wealthos-api`, `wealthos-db`, and `wealthos-redis`.
