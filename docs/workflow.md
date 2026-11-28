# Aurobotix — Step-by-Step Build Workflow (workflow.md)

**Companion to:** `spec.md` v1.0 · **Team:** you + Claude · **Environment:** Windows 11, local only

## How we work

1. We do **one step at a time**, in order. A step is finished only when its **Done when** checklist is fully ticked.
2. Every step ships **with its tests**. No step moves on with red tests.
3. Backend first, then frontend, inside each feature slice. The frontend always talks to the real API.
   MSW mocks are used only inside component tests.
4. Git: `main` holds working code. One branch per step (`step-05-car-listings`), merged to `main` when the
   step is done. Commit messages start with the spec ID, e.g. `[SEL-04] save draft on leaving step 1`.
5. At the end of each phase, run the **full regression**: `pytest --cov`, `npm run test`, and, from Phase 6
   on, `npx playwright test`.
6. If something in `spec.md` turns out wrong or missing, we update `spec.md` first, then the code.

Legend: ☐ to do · 🧪 tests required in this step

---

## Phase 0 — Project setup

### Step 0.1 — Repository and folders
- ☐ Create the GitHub repo `aurobotix` and clone it locally
- ☐ Create `backend/`, `frontend/`, `docs/` and put `spec.md` and `workflow.md` into `docs/`
- ☐ Root `.gitignore` (Python, Node, `.env`, `media/`, `.venv/`, `node_modules/`, `coverage/`, `playwright-report/`)
- ☐ Root `README.md` skeleton

**Done when:** the repo is on GitHub with the folder layout from spec §4.

### Step 0.2 — PostgreSQL
- ☐ Create the database `aurobotix` and user `aurobotix` (spec §15). Give the user `CREATEDB` so pytest can create the test database.
- ☐ Check the connection with `psql -U aurobotix -d aurobotix`

**Done when:** you can connect as `aurobotix`.

### Step 0.3 — Backend skeleton
- ☐ venv, `requirements.txt` / `requirements-dev.txt` (spec §3)
- ☐ `django-admin startproject config .`; split settings into `base.py`, `dev.py`, `test.py`; `.env` with python-decouple
- ☐ Create the apps: `common, accounts, catalog, cars, enquiries, notifications, adminpanel`
- ☐ **Custom User model before the first `migrate`** (`accounts.User`, email login, spec §7), with a `UserManager`
- ☐ DRF settings: JWT auth, pagination class, custom exception handler (error format from spec §8.1), throttling, drf-spectacular at `/api/docs/`, CORS for `localhost:5173`, `MEDIA_URL`/`MEDIA_ROOT`, console email backend; Django admin moved to `/django-admin/`
- ☐ `pytest.ini`, `conftest.py` (`api_client`, `user`, `admin_user`, `auth_client` fixtures), `factories.py` per app
- ☐ black + flake8 config
- 🧪 A smoke test: `/api/docs/` returns 200; an unknown URL returns the JSON error format

**Done when:** `python manage.py migrate` succeeds, `runserver` shows Swagger, and `pytest` is green.

### Step 0.4 — Frontend skeleton
- ☐ `npm create vite@latest frontend -- --template react`
- ☐ Install the packages from spec §3; set up Tailwind with the design tokens from spec §11 (colours, Inter font, container width)
- ☐ Folder structure from spec §4; `.env.example` with `VITE_API_BASE_URL`
- ☐ ESLint + Prettier; Vitest config (jsdom, `src/test/setup.js` with jest-dom and an MSW server)
- ☐ Playwright install (`npx playwright install chromium`) and `playwright.config.js` (Chromium and a mobile project, baseURL 5173)
- 🧪 One trivial Vitest test and one Playwright test that opens `/`

**Done when:** `npm run dev`, `npm run test`, `npm run lint` and `npx playwright test` all run green.

---

## Phase 1 — Foundations

### Step 1.1 — Backend common layer
- ☐ `common/choices.py`: every fixed list from spec §7 (cities, colours, features, fuels, …)
- ☐ `common/permissions.py`: `IsVerifiedUser`, `IsAdmin`, `IsOwner`, `IsNotAdmin`
- ☐ `common/pagination.py`: `CarPagination` (12) and `AdminPagination` (20), max 50
- ☐ `common/exceptions.py`: maps DRF and Django errors to `{"error":{code,message,fields}}`, plus a custom `InvalidTransition` (409)
- ☐ `adminpanel/models.py` `ActivityLog` and `common/activity.py` `log_activity(actor, action, target, meta)`
- ☐ `notifications/models.py` `Notification` and `notifications/services.py` `notify(...)`
- 🧪 Unit tests for each permission, the exception format, `log_activity` and `notify`

**Done when:** tests are green, and the migrations exist for ActivityLog and Notification.

### Step 1.2 — Frontend shell
- ☐ `api/axiosClient.js`: base URL, Bearer interceptor, single-flight refresh on 401 with a request queue, logout on refresh failure, error normaliser
- ☐ `context/AuthContext.jsx` (spec §10.2), with tokens in localStorage
- ☐ `routes/`: `AppRoutes`, `ProtectedRoute` (with `?next=`), `GuestOnlyRoute`, `AdminRoute`; placeholder pages for every route in spec §10.1
- ☐ Layout: `AppHeader` (per screenshot plus nav links, mobile drawer), `AppFooter`, `PageContainer`, `AdminLayout` skeleton
- ☐ Common components: Button, Input, Select, Checkbox, Textarea, Modal, ConfirmDialog, ToastProvider, Loader, Skeleton, EmptyState, ErrorState, Badge, StatusBadge, Pagination, Tabs
- ☐ `utils/format.js`: formatPrice (₹8,50,000), formatPriceShort (₹8.5 L), formatKm, formatDate, timeAgo
- ☐ `hooks/useFetch.js`, `hooks/useQueryParams.js`, `hooks/useDebounce.js`
- ☐ Static pages: How it works, Help, Terms, Privacy, 404
- 🧪 Tests: format utils, `useQueryParams`, the axios refresh logic (MSW: 401 → refresh → retry; refresh fails → logout), the route guards, Modal focus/Esc

**Done when:** every route renders its placeholder, guards redirect correctly, and tests are green.

---

## Phase 2 — Accounts (ACC-01 … ACC-10)

### Step 2.1 — Auth backend
- ☐ Register serializer (rules from spec §8.2; phone regex; city from the list; password validators; `accept_terms`)
- ☐ Verification token (Django `signing.TimestampSigner`, 24 h), printing the link `http://localhost:5173/verify-email?token=…`
- ☐ verify-email, resend-verification (neutral response)
- ☐ Login (custom TokenObtainPair: rejects unverified with `email_not_verified` and blocked with `account_blocked`; returns `user`), refresh (rotate plus blacklist), logout
- ☐ Password reset (Django `PasswordResetTokenGenerator`, uid+token, link printed), confirm, change-password
- ☐ Throttling on the auth endpoints
- ☐ Test settings: `locmem` email and the `GET /api/v1/test/outbox/` endpoint behind `ENABLE_TEST_ENDPOINTS`
- 🧪 Integration tests for every endpoint (happy path, duplicate email, weak password, mismatched passwords, unverified login, blocked login, expired or invalid tokens, neutral responses, refresh after logout fails)

**Done when:** all auth endpoints are in Swagger and the tests are green.

### Step 2.2 — Profile backend
- ☐ `GET/PATCH users/me/`, `POST/DELETE users/me/avatar/` (Pillow validation, resized to 256 px, UUID filename)
- 🧪 Tests: edit allowed fields only, email unchanged, invalid phone, bad image type, too large

**Done when:** the tests are green.

### Step 2.3 — Auth frontend
- ☐ `schemas/auth.js` (Zod, same rules as the backend)
- ☐ Pages: Register (with terms checkbox and success screen "Check your email"), Login (show/hide password, resend action on `email_not_verified`, honours `?next=`), VerifyEmail (verified / expired / invalid with resend), ForgotPassword, ResetPassword
- ☐ Profile page: edit details, avatar upload, change-password form
- ☐ Header shows a "Login / Register" button or the profile menu; Logout
- ☐ Server `error.fields` mapped onto the form fields
- 🧪 Component tests: each schema, register validation blocks the request, the login error states, `next` redirect, profile save
- 🧪 E2E-01, E2E-02, E2E-03

**Done when:** you can register, verify through the console link, log in, reset your password and edit your profile in the browser, and all the tests are green.

---

## Phase 3 — Catalog and seed data

### Step 3.1 — Catalog backend
- ☐ `Brand` and `CarModel` models, migrations, Django admin registration
- ☐ `GET brands/`, `GET brands/{id}/models/`, `GET meta/`
- 🧪 Tests: only active items returned; meta contains every list

### Step 3.2 — Seed command (part 1)
- ☐ `seed_data` command: admin, users (verified, unverified, blocked), brands and models. Add `--reset`.
- ☐ Structure it so later steps add sections (cars, images, favourites, enquiries…)
- 🧪 Test: the command runs twice without duplicates

**Done when:** `python manage.py seed_data` loads the users and catalog, and the tests are green.

---

## Phase 4 — Car listings backend (core)

### Step 4.1 — Car models
- ☐ `Car`, `CarImage`, `Favorite`, `CarView`, `Report` models with the constraints and indexes from spec §7, plus `search_vector` with a GIN index (refreshed on save)
- ☐ Querysets: `Car.objects.public()` (active, not deleted, seller not blocked), `.for_owner(user)`
- 🧪 Model tests: CHECK constraints, unique constraints, `public()` excludes each hidden case

### Step 4.2 — Lifecycle service
- ☐ `cars/services/lifecycle.py`: `create_draft`, `update_car` (applies the "any edit → pending" rule), `submit`, `approve`, `reject`, `deactivate`, `reactivate`, `mark_sold` (closes enquiries), `soft_delete`, `toggle_featured`. Each one logs activity and sends notifications as spec §6.2 says; `approve` handles `price_drop`.
- ☐ `validate_for_submit(car)`: every rule from spec §6.4 plus ≥ 1 image
- 🧪 Unit tests: **every row of the §6.2 transition table**, every invalid transition → `InvalidTransition`, price-drop only when the price is lower, `mark_sold` closes enquiries

### Step 4.3 — Owner APIs
- ☐ Serializers: `CarCardSerializer`, `CarDetailSerializer` (seller_contact rule DET-03), `CarDraftSerializer` (step 1 required, rest optional), `CarUpdateSerializer`
- ☐ `POST cars/`, `PATCH cars/{id}/`, `DELETE`, `submit/`, `deactivate/`, `reactivate/`, `mark-sold/`, `users/me/listings/` (with status counts)
- ☐ Images: `POST cars/{id}/images/` (multi-file, Pillow check, ≤ 5 MB → 413, max 10 → `limit_reached`, resize plus WebP thumbnail), `DELETE`, `PUT images/order/`. Image changes on active, inactive or rejected cars → pending.
- 🧪 Integration tests: ownership (user B → 403/404), admins can't create, every field validation, image rules, status changes through the API

### Step 4.4 — Public and user read APIs
- ☐ `GET cars/` with django-filter (every filter in spec §8.5; `fuel` as a comma list; `q` through SearchQuery on `search_vector`), ordering, `CarPagination`
- ☐ `GET cars/featured/` (with fallback), `GET cars/compare/?ids=` (guest vs user shape, max 3 ids), `GET cars/{id}/` (auth; records a view as in DET-06; 404 rules DET-07), `GET cars/{id}/similar/` (DET-05)
- ☐ `users/me/recently-viewed/`
- 🧪 Tests: each filter alone and combined, each ordering, keyword search, blocked seller hidden, compare shapes, detail 404s, view counting once per day (freezegun), similar-cars rules, query count limits

### Step 4.5 — Seed command (part 2)
- ☐ Add about 80 cars across statuses and cities, Pillow placeholder images (2–4 each), featured flags, approved_at dates spread over 60 days

**Phase 4 done when:** every car endpoint is in Swagger, `pytest --cov` is green with coverage ≥ 80%, and the seeded cars appear in `GET /api/v1/cars/`.

---

## Phase 5 — Browse, details and compare (frontend)

### Step 5.1 — Home page (BRW-01) — pixel-match the screenshot
- ☐ Hero, trust strip, quick-search cards (brand, budget min/max, fuel, location) → navigates to `/cars?...`
- ☐ Featured Cars grid (`cars/featured/`) with count; Recently Added row
- ☐ `CarCard` exactly as in the screenshot (Verified pill, meta line, price, View Details), plus heart and compare buttons
- ☐ CTA cards: **Compare Cars** (violet) and **Sell Your Car** (green); How it works section; footer
- 🧪 Component tests: CarCard renders all fields and the image fallback; quick search builds the correct URL; empty featured state

### Step 5.2 — Browse page (BRW-02 … BRW-08)
- ☐ `FilterSidebar` (desktop) / `FilterDrawer` (mobile) with every filter; dependent brand → model; budget presets
- ☐ Filters ⇄ URL through `useQueryParams`; changing a filter resets the page; filter chips with ×; Clear all
- ☐ Sort dropdown, result count, skeleton grid, empty state, error state with retry, pagination
- ☐ Header search box → `/cars?q=`
- 🧪 Component tests: changing a filter updates the URL and resets the page; chips clear individually; empty state shows

### Step 5.3 — Car detail page (DET-01 … DET-07)
- ☐ Guest "View Details" → `/login?next=/cars/:id`
- ☐ Gallery with thumbnails and lightbox, title and price block, spec list, features chips, service history, description, seller block (contact hidden or shown), Verified badge
- ☐ Action buttons (favourite, compare, contact seller, report placeholders wired in later steps); an owner banner with "Manage listing"
- ☐ Similar cars row; "This car is no longer available" state
- 🧪 Component tests: hidden vs revealed contact, owner view, 404 state

### Step 5.4 — Compare (CMP-01 … CMP-03)
- ☐ `useCompare` (localStorage, max 3, toast when full), compare buttons on cards and detail, floating `CompareBar`
- ☐ `/compare`: guest view (price only plus a login prompt), user view (full spec table with best values highlighted), unavailable cars
- 🧪 Tests: `useCompare` limits; guest vs user rendering
- 🧪 E2E-04, E2E-05, E2E-06

**Phase 5 done when:** a guest can search and compare by price, logging in shows the details, and all the tests are green.

---

## Phase 6 — Sell car wizard and My Listings (frontend)

### Step 6.1 — Wizard framework
- ☐ `schemas/car.js`: step1–step5, `draftSchema`, `submitSchema` (spec §6.4); engine cc conditional on fuel
- ☐ `/sell-car` (new) and `/sell-car/:id` (continue or edit): loads the car, `Stepper` progress, Back / Continue / Save Draft; drafts banner (SEL-01)
- ☐ Step 1 creates the draft (POST) on Continue or Save Draft; later steps PATCH (SEL-04)
- ☐ Edit of an active, inactive or rejected car: a confirm dialog "Saving will send this listing back for admin review" (SEL-07); sold → read-only message

### Step 6.2 — Steps 1–3
- ☐ Step 1: brand → model dependent selects, variant, years
- ☐ Step 2: km, fuel, transmission, owners, engine cc (hidden for electric), colour, city
- ☐ Step 3: features checkbox grid, service history radio, description with a character counter

### Step 6.3 — Step 4 photos
- ☐ `FileUploader`: drag-and-drop and picker, client checks (type, ≤ 5 MB, ≤ 10 total) with per-file errors, upload progress per file (axios `onUploadProgress`), thumbnails, remove, drag to reorder (or up/down buttons), "Primary" label on the first
- ☐ Photos persist when moving between steps (they are on the server)

### Step 6.4 — Steps 5–6 and submit
- ☐ Step 5: price input with live ₹ formatting and the short form (₹8.5 L)
- ☐ Step 6: full read-only summary with an "Edit" link per section, accuracy checkbox, Submit for Review → `submit/` → success screen → My Listings
- ☐ Server validation errors jump to the step that has the error

### Step 6.5 — My Listings (LST-01 … LST-04)
- ☐ Status tabs with counts, rows with status badge and message (spec §6.3), reject reason, views and enquiry counts
- ☐ Actions per status with confirm dialogs: Continue / Edit, Deactivate, Reactivate, Mark as Sold, Delete
- 🧪 Component tests: each step schema, draft saved with step 1 only, submit blocked without photos, file errors, edit warning dialog, actions shown per status
- 🧪 E2E-07, E2E-08, E2E-11 (edit-goes-pending part, using the API to approve first), E2E-15

**Phase 6 done when:** a user can create, save, continue, submit, edit and manage listings in the browser, and all the tests are green.

---

## Phase 7 — Favourites, recently viewed and dashboard

### Step 7.1 — Backend
- ☐ `favorites/` (GET, `ids/`, POST, DELETE), `users/me/dashboard/` counts
- 🧪 Integration tests: duplicate → 409, unavailable car flagged, counts correct

### Step 7.2 — Frontend
- ☐ `FavoriteButton` (optimistic toggle, revert on error; guests → login); favourite ids loaded once after login
- ☐ `/favorites` page with unavailable handling
- ☐ `/dashboard`: Buying and Selling sections, recently viewed row, onboarding cards for new users
- 🧪 Component tests: optimistic toggle and revert; dashboard empty vs filled

**Done when:** favourites and the dashboard work end to end, and the tests are green.

---

## Phase 8 — Enquiries and messages

### Step 8.1 — Backend
- ☐ `Enquiry` and `Message` models; `enquiries/` (box filter, unread counts, last message), create (ENQ-01 rules, 409 with `enquiry_id` if it exists), detail, messages GET/POST (409 if closed), `read/`, `close/`, `reopen/`
- ☐ Notifications: `enquiry_new` and `message_new` (de-duplicated per thread)
- ☐ Seed command part 3: enquiries and messages
- 🧪 Tests: only participants can access; owner and admin can't enquire; inactive car refused; closed thread refused; contact reveal on car detail after an enquiry; unread counts

### Step 8.2 — Frontend
- ☐ `ContactSellerDialog` (Zod, disabled while sending) → becomes "Open conversation" afterwards
- ☐ `/my-enquiries` with Sent and Received tabs and unread badges
- ☐ `/my-enquiries/:id` thread: messages, reply box, 10 s polling via `usePolling` (paused when the tab is hidden), mark read on open, close/reopen for the seller
- 🧪 Component tests: double click sends once; closed thread hides the reply box
- 🧪 E2E-13, E2E-14

**Done when:** buyer and seller can talk in two browsers, and all the tests are green.

---

## Phase 9 — Notifications and reports

### Step 9.1 — Notifications
- ☐ Backend: list, unread-count, read, read-all. Check that `listing_approved`, `listing_rejected` and `price_drop` (from the lifecycle service) and the enquiry notifications all fire.
- ☐ Frontend: bell with count (30 s polling plus on route change), dropdown (latest 5, mark all read), `/notifications` page; clicking an item marks it read and navigates
- 🧪 Backend and component tests

### Step 9.2 — Reports
- ☐ Backend: `POST cars/{id}/report/` (one open report per user per car)
- ☐ Frontend: `ReportDialog` on the detail page (Zod: details required when the reason is "other")
- 🧪 Tests: duplicate open report → 409; validation

**Done when:** notifications appear for all 5 events, reports can be filed, and the tests are green.

---

## Phase 10 — Admin backend (ADM-01 … ADM-12)

### Step 10.1 — Admin users and listings
- ☐ Every `admin/*` view uses `IsAdmin`
- ☐ Users: list (search and filters), detail with listings and counts, PATCH role, block (blacklist all outstanding refresh tokens, console email), unblock; no self-block or self-demote
- ☐ Cars: list (filters including `deleted`), detail, PATCH (admin edit, status unchanged), approve, reject, deactivate, remove, feature; every action through the lifecycle service with `log_activity`
- 🧪 Tests: non-admin 403 on **every** admin endpoint (parametrised), block effects (login refused, refresh fails, listings hidden), every moderation action

### Step 10.2 — Admin enquiries, reports and master data
- ☐ Enquiries list and detail (read-only)
- ☐ Reports list, resolve, dismiss
- ☐ Brands and models CRUD with activate/deactivate
- 🧪 Tests

### Step 10.3 — Stats, analytics, activity and export
- ☐ `admin/stats/`; `admin/analytics/?from=&to=` (daily series with Trunc, by city, by brand, by status)
- ☐ `admin/activity/` with filters
- ☐ `admin/export/?type=` streaming CSV for users, cars, enquiries and activity (applies the same filters)
- ☐ Seed command part 4: reports, notifications, activity history
- 🧪 Tests: stats numbers against a known fixture; analytics date range; CSV header and rows

**Phase 10 done when:** every admin endpoint is in Swagger, tests are green and coverage is ≥ 80%.

---

## Phase 11 — Admin frontend

### Step 11.1 — Admin layout and overview
- ☐ `AdminLayout` with sidebar (Overview, Analytics, Listings, Users, Enquiries, Reports, Master Data, Activity), mobile collapse
- ☐ Overview: StatCards, pending queue preview, recent activity

### Step 11.2 — Listings moderation
- ☐ `/admin/listings`: tabs (Pending queue / All), filters, DataTable, pagination
- ☐ `/admin/listings/:id`: photos, all fields, seller info, action bar with Approve, Reject (reason dialog), Deactivate, Edit (form reusing the car schemas), Remove, Feature toggle, all with confirm dialogs and result toasts

### Step 11.3 — Users, enquiries and reports
- ☐ `/admin/users` and `/admin/users/:id` (block/unblock with reason, role change)
- ☐ `/admin/enquiries` and `/admin/enquiries/:id` (read-only thread)
- ☐ `/admin/reports` (resolve/dismiss with note, link to the listing)

### Step 11.4 — Master data, activity, analytics and export
- ☐ `/admin/master-data`: brands and models tables, add/rename, activate toggle
- ☐ `/admin/activity`: filters, table, Export CSV buttons (blob download)
- ☐ `/admin/analytics`: date range picker, Recharts line and bar charts in `ChartCard`, empty state
- 🧪 Component tests: AdminRoute guard, reject requires a reason, confirm dialogs, CSV download call
- 🧪 E2E-09, E2E-10, E2E-12, E2E-16, E2E-17, E2E-18, E2E-19, E2E-20

**Phase 11 done when:** the admin can run the whole platform from the UI, and all the tests are green.

---

## Phase 12 — Hardening and full functional test run

### Step 12.1 — Complete the E2E suite
- ☐ Every scenario E2E-01 … E2E-21 implemented and passing (Chromium plus the mobile project)
- ☐ A Playwright global setup that resets and seeds the test database before the run

### Step 12.2 — Quality pass
- ☐ Backend coverage ≥ 80% (fill the gaps)
- ☐ Query-count check on every list endpoint; check EXPLAIN on the car search
- ☐ Security checklist: object-level permissions, upload validation, no secrets in git, CORS, throttling, `DEBUG` handling
- ☐ Responsive pass at 360 / 768 / 1280 px on every page
- ☐ Accessibility pass: labels, focus, alt text, keyboard dialogs; Lighthouse accessibility ≥ 90 on Home and Browse
- ☐ Lint clean (ESLint, flake8, black)
- ☐ Fix every bug found; each fix adds a test

**Done when:** all three test suites are green, coverage is ≥ 80%, and there are no known critical or high bugs.

---

## Phase 13 — Submission package

- ☐ `README.md`: overview, features, tech stack, Windows setup (spec §15), seed accounts, how to run each test suite, project structure
- ☐ `docs/screenshots/`: Home, Browse, Detail, Compare (guest and user), Wizard steps, My Listings, Enquiry thread, Dashboard, each admin screen, at desktop and mobile widths
- ☐ `docs/api.md` or a link to Swagger, plus an exported `openapi.yaml`
- ☐ `docs/test-report.md`: coverage summary, Vitest results, Playwright HTML report snapshot
- ☐ `docs/demo-script.md`: a 10-minute walkthrough (guest → register → sell → admin approve → buyer enquiry → chat → mark sold → admin analytics and export)
- ☐ Tag the release `v1.0.0` on GitHub

**Done when:** a fresh clone on another Windows machine can be set up from the README and the demo script runs start to finish.

---

## Progress tracker

| Phase | Title | Status |
|---|---|---|
| 0 | Project setup | ☐ |
| 1 | Foundations | ☐ |
| 2 | Accounts | ☐ |
| 3 | Catalog and seed | ☐ |
| 4 | Car listings backend | ☐ |
| 5 | Browse, details, compare | ☐ |
| 6 | Sell wizard and My Listings | ☐ |
| 7 | Favourites and dashboard | ☐ |
| 8 | Enquiries and messages | ☐ |
| 9 | Notifications and reports | ☐ |
| 10 | Admin backend | ☐ |
| 11 | Admin frontend | ☐ |
| 12 | Hardening and E2E | ☐ |
| 13 | Submission package | ☐ |
