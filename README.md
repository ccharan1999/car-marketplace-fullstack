# Aurobotix — Car Marketplace (Full Stack)

Used-car marketplace for India. Guests browse and search; logged-in users buy (through enquiries and
messages) and sell (6-step wizard with drafts and photos); admins approve listings and manage users.

| Layer | Stack |
|---|---|
| Backend | Python 3.12+, Django 5.2 LTS, Django REST Framework, SimpleJWT, PostgreSQL |
| Frontend | React 19 (Vite, JavaScript), React Router 7, Axios, Tailwind CSS 4, React Hook Form + Zod |
| Tests | pytest-django · Vitest + React Testing Library + MSW · Playwright |

Requirements: [`docs/spec.md`](docs/spec.md) · Build plan: [`docs/workflow.md`](docs/workflow.md)

---

## Features

**Buyers and sellers**
- **Accounts:** register → verify email (link printed in the Django console) → login; forgot/reset
  password; profile with photo; change password. JWT with automatic refresh.
- **Browse:** home page with quick search and featured cars; search with filters (brand, model, budget,
  fuel, transmission, body type, year, km, owners, city), sorting and pagination — all kept in the URL.
- **Car details (login required):** photo gallery, specs, features, similar cars. Seller phone/email
  appear only after you send an enquiry. Report a suspicious listing.
- **Compare:** pick up to 3 cars from any card; guests compare prices, logged-in users compare every
  spec with the best values highlighted.
- **Sell:** 6-step wizard (Vehicle → Condition → Features → Photos → Price → Review) with Save draft,
  photo upload/reorder, and full validation on submit. **Every change to a listing goes back to admin
  review.**
- **My listings:** status tabs, reject reasons, deactivate / reactivate / mark as sold / delete.
- **Dashboard:** buying and selling numbers, recently viewed cars, onboarding for new users.
- **Favourites**, **enquiries** (Sent/Received inbox, conversation thread refreshing every 10 s,
  seller can close/reopen) and a **notification bell** (new enquiry, new message, listing approved or
  rejected, price drop on a saved car).

**Admin console**
- Overview stats and review queue; approve / reject / hide / remove / feature listings.
- Users (block / unblock, change role), reports queue (resolve / dismiss), all enquiries (read-only),
  brands and models, activity log.
- Analytics charts (daily listings, users and enquiries; active stock by city, brand and status) with
  date ranges and a table view.
- CSV export of users, listings, enquiries and the activity log, using the table's current filters.

---

## Local setup (Windows 11, PowerShell)

### 1. Database (once)
Open **SQL Shell (psql)** from the Start Menu, press Enter for the defaults, enter your `postgres`
password, then run:
```sql
CREATE USER aurobotix WITH PASSWORD 'aurobotix' CREATEDB;
CREATE DATABASE aurobotix OWNER aurobotix;
```

### 2. Backend
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1          # if blocked: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
pip install -r requirements-dev.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_data          # demo data: users, 80 cars with placeholder photos
python manage.py runserver
```
- API docs (Swagger): http://localhost:8000/api/docs/
- Django admin: http://localhost:8000/django-admin/
- Verification and password-reset **emails are printed in this terminal** — copy the link from there.
- Reload demo data from scratch any time: `python manage.py seed_data --reset`

### 3. Frontend (second terminal)
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```
App: http://localhost:5173 (needs Node 20.19+ or 22.12+)

### Demo accounts (after `seed_data`)
| Role | Email | Password |
|---|---|---|
| Admin | admin@aurobotix.test | Admin@12345 |
| Users | user1@aurobotix.test … user10@aurobotix.test | User@12345 |
| Unverified user | unverified@aurobotix.test | User@12345 |
| Blocked user | blocked@aurobotix.test | User@12345 |

---

## Tests

| Suite | Command | What it covers |
|---|---|---|
| Backend unit + integration | `cd backend` → `pytest --cov` | 188 tests, ~97% coverage: every API endpoint, permissions, the listing lifecycle, validation, search, CSV, analytics |
| Frontend unit + component | `cd frontend` → `npm run test` | 62 tests: Zod schemas, utils, API client refresh logic, route guards, login/register, browse, car card, sell wizard, compare, notifications, dashboard, reports |
| Functional E2E (real browser) | `cd frontend` → `npx playwright install chromium` (once) → `npx playwright test` | 16 scenarios: register/verify/login, password reset, guest browse + filters, login-redirect, full sell wizard + admin approval, edit → re-review → reject, deactivate/sold, enquiry + chat + contact reveal, compare (guest → user), price-drop notification, report → admin resolve, CSV export + analytics, block user, master data, admin access, mobile |

The E2E run starts its **own** servers (Django on :8001, Vite on :5174) and its own database
`aurobotix_e2e`, which it creates and re-seeds each run — your dev data is never touched. Stop your
normal servers first only if those ports are busy. HTML report: `npx playwright show-report`.

Lint: `cd backend` → `black --check . && flake8` · `cd frontend` → `npm run lint`

---

## Project structure
```
backend/
  config/            settings (base/dev/test), urls
  common/            choices, permissions, errors, images, seed_data & prepare_e2e commands
  accounts/          user model, auth & profile APIs
  catalog/           brands, models, /meta/ dropdown lists
  cars/              listings: models, lifecycle service, images, search filters, favourites
  enquiries/         enquiries + messages
  notifications/     notification model + service
  adminpanel/        admin APIs, activity log
frontend/
  src/api/           axios client (JWT refresh), one function per endpoint
  src/components/    common UI, layout, car card
  src/context/       auth, toasts, favourites
  src/features/      one folder per area (auth, home, cars, sell, listings, favorites, enquiries, admin…)
  src/hooks/ schemas/ utils/ routes/
  e2e/               Playwright tests
docs/                spec.md, workflow.md
```

### Design principles used
- **Thin views, logic in services:** every listing status change goes through one module
  (`cars/services/lifecycle.py`), so rules, logging and notifications live in one place.
- **Reads vs writes separated:** `selectors.py` for queries, `services/` for changes.
- **Same validation on both sides:** Zod schemas (frontend) mirror the DRF serializers (backend).
- **One error format** for every API response: `{"error": {"code", "message", "fields"}}`.
- **Small, single-purpose components;** pure helpers live in plain `.js` files and are unit-tested.
