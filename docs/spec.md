# Aurobotix Car Resale Platform — Specification (spec.md)

**Version:** 1.0 · **Date:** 27 Nov 2026 · **Type:** Internal project submission (local only, not production)

This document is the single source of truth for what we build. It replaces the scope in the original
Aurobotix phase documents wherever the two differ (most importantly: **no AI features**).

---

## 1. Overview

Aurobotix is a used-car marketplace for India (prices in INR). Three kinds of people use it:

| Role | What they do |
|---|---|
| **Guest** (not logged in) | Browse the home page and the car list, search and filter, compare cars by **price only**. Must log in to see car details. |
| **User** (logged in, email verified) | Everything a guest can do, plus: view car details, sell cars (6-step wizard with drafts), favourites, full comparison, enquiries and messages with sellers, notifications, reports, dashboard, profile. One account both buys and sells. |
| **Admin** | Separate admin console: dashboard, analytics, user management, listing moderation, enquiries, reports, brands/models, activity log, CSV export. |

"Buying" happens **indirectly**: the buyer sends an enquiry, both sides talk through messages, and the seller
marks the car as sold. There is no payment or booking.

### 1.1 Out of scope

- Every AI feature: price prediction, fair-price badge, recommendations, price analysis, chatbot
- Payments, token booking, test-drive scheduling
- Real-time WebSockets, Redis, Celery (we use REST plus polling)
- Real email delivery (emails go to the Django console)
- Cloud storage (photos are stored on local disk)
- Docker, CI/CD and deployment (everything runs locally)
- Login with Google or phone OTP; login lockout
- Multiple languages or currencies

---

## 2. Decisions log

| # | Topic | Decision |
|---|---|---|
| D1 | Team | Built by you and Claude only; plan is step by step |
| D2 | Backend | Python 3.12+, Django 5.2 LTS, Django REST Framework |
| D3 | Database | PostgreSQL 16, installed locally on Windows 11 (no Docker) |
| D4 | Frontend | React 19 with Vite 8, **JavaScript** (no TypeScript). Needs Node **20.19+** or 22.12+. |
| D5 | Frontend libraries | React Router 7, Axios, Tailwind CSS, React Hook Form + Zod, Recharts (admin charts only). Data fetching through custom hooks (`useState`/`useEffect`). Auth state in React Context. |
| D6 | Auth | JWT (SimpleJWT): access token 15 min, refresh token 7 days, rotation plus blacklist. Both tokens kept in **localStorage**; Axios refreshes automatically. |
| D7 | Roles | `user` (buys and sells) and `admin`. Admins cannot post cars or send enquiries. |
| D8 | Email verification | **Required before login.** Emails print to the console. |
| D9 | Listing approval | Every new listing **and every change** to a listing goes back to admin approval (`pending`). |
| D10 | Seller contact | Seller phone and email stay hidden until the buyer has sent an enquiry on that car. |
| D11 | Guest access | Guests can see the list and cards. "View Details" requires login and returns to the car afterwards. Compare: guests see price only; users see all specs. |
| D12 | Sell wizard | 6 steps with Save Draft. A draft needs Step 1 only; full validation runs on Submit. |
| D13 | Statuses | `draft`, `pending`, `active`, `inactive`, `rejected`, `sold`, plus soft delete |
| D14 | Car fields | All fields required (engine cc not applicable to electric cars; see §6.4) |
| D15 | Notifications | Stored in the database; the bell polls every 30 s. Five types (see §9). |
| D16 | Enquiries | One thread per buyer per car. Seller can close or reopen a thread. |
| D17 | Photos | JPG/PNG/WebP, max 5 MB each, 1–10 per car. The first photo is the primary. Resized with Pillow. Stored locally. |
| D18 | Admin | Everything, including CSV export, enquiries view, reports queue and Recharts analytics |
| D19 | Featured cars | Admin can mark cars as featured. If none are featured, the home page shows the newest cars. |
| D20 | "Verified Listing" badge | Shown on every approved (`active`) car |
| D21 | Seed data | `seed_data` command; placeholder car images generated with Pillow |
| D22 | Testing | Backend unit and integration (pytest-django, ≥ 80% coverage), frontend component (Vitest + RTL + MSW), functional end-to-end (Playwright) |
| D23 | Design | Follows the supplied home-page screenshot; other pages reuse the same style (§11) |
| D24 | Dev environment | Windows 11, Python, Node 20.19+ and PostgreSQL 18 installed; Git + GitHub |
| D25 | Build scope (deadline) | Priority 1 built first, then Priority 2 (compare, notification bell, dashboard, reports, analytics, activity-log screen, CSV export, admin enquiries screen). Both are done. |
| D26 | Home page CTA | The violet card is "Compare Cars" (replaces the AI card) |
| D27 | Home quick filters | The four quick-filter cards filter the home grid in place and show "N cars found" + "See all" (matches the design screenshot) |
| D29 | CSV export URLs | One export per admin table, using that table's filters: `admin/users/export/`, `admin/cars/export/`, `admin/enquiries/export/`, `admin/activity/export/` (replaces the single `admin/export/?type=`) |
| D30 | Dashboard API | `GET users/me/dashboard/` returns `{buying: {favorites, enquiries_sent, unread_messages}, selling: {listings: {all, <status>…}, enquiries_received, unread_messages, total_views}}` |
| D28 | E2E isolation | Playwright runs its own Django (:8001, test settings) and Vite (:5174) on a separate `aurobotix_e2e` database |

---

## 3. Tech stack

### Backend
`Django 5.x`, `djangorestframework`, `djangorestframework-simplejwt` (with `token_blacklist`), `django-filter`,
`drf-spectacular` (Swagger at `/api/docs/`), `django-cors-headers`, `psycopg[binary]` 3, `Pillow`,
`python-decouple`. PostgreSQL full-text search uses `django.contrib.postgres`.

Dev/test: `pytest`, `pytest-django`, `pytest-cov`, `factory-boy`, `Faker`, `freezegun`.

### Frontend
`react@19`, `react-dom`, `react-router-dom@7`, `axios`, `react-hook-form`, `zod@4`, `@hookform/resolvers`,
`recharts`, `tailwindcss@4` (via `@tailwindcss/vite`; design tokens in `src/index.css` `@theme`, no `tailwind.config.js`).

Dev/test: `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`,
`jsdom`, `msw@3`, `@playwright/test`, `eslint`, `prettier`.
Note: MSW v3 intercepts `fetch`, so the test setup switches Axios to its fetch adapter (tests only).

---

## 4. Repository structure

```
aurobotix/
├── backend/
│   ├── config/
│   │   ├── settings/ base.py · dev.py · test.py
│   │   ├── urls.py · wsgi.py · asgi.py
│   ├── common/          # exception handler, pagination, permissions, choices, activity-log service, utils
│   ├── accounts/        # custom User, register/verify/login/reset, profile, avatar
│   ├── catalog/         # Brand, CarModel, /meta/ (cities, fuels, colours, features…)
│   ├── cars/            # Car, CarImage, Favorite, CarView, Report; search, compare, similar, lifecycle service
│   ├── enquiries/       # Enquiry, Message
│   ├── notifications/   # Notification + service used by other apps
│   ├── adminpanel/      # admin-only APIs, ActivityLog, stats, analytics, CSV export
│   ├── <app>/tests/     # tests live inside each app
│   ├── media/           # uploaded files (git-ignored)
│   ├── manage.py · pytest.ini · requirements.txt · requirements-dev.txt · .env.example
├── frontend/
│   ├── src/
│   │   ├── api/         # axiosClient.js (JWT + refresh interceptor), one file per resource
│   │   ├── components/  # common/ · layout/ · car/ · forms/
│   │   ├── context/     # AuthContext.jsx
│   │   ├── features/    # auth/ home/ cars/ compare/ sell/ dashboard/ listings/ favorites/
│   │   │                # enquiries/ notifications/ profile/ admin/ static/
│   │   ├── hooks/       # useFetch, usePolling, useDebounce, useQueryParams, useCompare …
│   │   ├── routes/      # AppRoutes.jsx, ProtectedRoute.jsx, GuestOnlyRoute.jsx, AdminRoute.jsx
│   │   ├── schemas/     # Zod schemas (auth, car steps, enquiry, admin forms)
│   │   ├── utils/       # formatPrice (₹8,50,000), formatKm, dates, constants
│   │   └── test/        # setup, MSW handlers, test utils
│   ├── e2e/             # Playwright functional tests
│   ├── .env.example · .env.test · vite.config.js · eslint.config.js · playwright.config.js
├── docs/  spec.md · workflow.md · screenshots/
├── README.md · .gitignore
```

URL layout:
- React dev server: `http://localhost:5173`
- Django: `http://localhost:8000`
- API: `/api/v1/…`, Swagger: `/api/docs/`
- Django's built-in admin: `/django-admin/` (so it doesn't clash with the React `/admin` pages)
- Uploaded files: `/media/…` (served by Django in development)

---

## 5. Functional requirements

IDs are referenced in `workflow.md`, in tests and in commit messages.

### 5.1 Accounts (ACC)
| ID | Requirement |
|---|---|
| ACC-01 | Register with full name, email, mobile, city, password, confirm password and a terms checkbox. Duplicate email is rejected. |
| ACC-02 | After registering, a verification link is "sent" (printed to the console). It is valid for 24 hours. |
| ACC-03 | Opening the link verifies the account. Expired or invalid links show a message and a resend button. |
| ACC-04 | Resend verification email (the response is the same whether or not the account exists). |
| ACC-05 | Log in with email and password. Unverified accounts are refused with code `email_not_verified`; blocked accounts with `account_blocked`. |
| ACC-06 | Log out (blacklists the refresh token). |
| ACC-07 | Forgot password: the response is the same whether or not the email exists. The reset link is printed to the console and valid for 1 hour. |
| ACC-08 | Reset password with the link's token. |
| ACC-09 | View and edit profile (name, mobile, city) and upload an avatar. Email cannot be changed. |
| ACC-10 | Change password while logged in (current password required). |

### 5.2 Browse and search (BRW)
| ID | Requirement |
|---|---|
| BRW-01 | Home page: hero, trust strip, quick search (brand, budget, fuel, location), featured cars, recently added cars, "Compare Cars" and "Sell Your Car" cards, how it works, footer. |
| BRW-02 | Header search box searches by keyword (brand, model, variant, description). |
| BRW-03 | Browse page lists `active` cars with pagination (12 per page). |
| BRW-04 | Filters: keyword, brand → model (dependent dropdowns), min/max price, min/max year, fuel (multi-select), transmission, min/max km, owners, body type, city. |
| BRW-05 | Sort: newest, price low→high, price high→low, year newest, km lowest. |
| BRW-06 | Filters live in the URL. Changing a filter resets to page 1. Each filter can be cleared on its own, or all at once. |
| BRW-07 | Empty state with a "Clear filters" button. A result count is always shown. |
| BRW-08 | Listings from blocked sellers never appear publicly. |

### 5.3 Car details (DET), logged-in users only
| ID | Requirement |
|---|---|
| DET-01 | Guests who click "View Details" go to `/login?next=/cars/:id` and return to the car after logging in. |
| DET-02 | The detail page shows a gallery (thumbnails and lightbox), title, price, Verified badge, all specs, features, service history, description, city, and seller first name and "member since". |
| DET-03 | Seller phone and email are shown only once the user has an enquiry on this car, or is the owner or an admin. |
| DET-04 | Actions: Favourite, Add to Compare, Contact Seller (enquiry dialog), Report Listing. Owners see "Edit / Manage" instead. |
| DET-05 | Similar cars: up to 6 `active` cars with the same body type, price within ±25%, excluding this car. If there are fewer than 6, fill with the same brand. |
| DET-06 | Opening a detail page records a view (recently viewed) and increments `views_count` once per user per day. |
| DET-07 | Non-owners get a 404 for cars that are not `active`, deleted, or from a blocked seller. |

### 5.4 Compare (CMP)
| ID | Requirement |
|---|---|
| CMP-01 | Add up to 3 cars to compare from cards or the detail page. The list is kept in localStorage, and a floating compare bar shows the count. |
| CMP-02 | `/compare` is open to everyone. **Guests** see image, title, year and price only, with a "Log in to compare full specs" prompt. **Users** see every spec side by side, with the lowest price, lowest km and newest year highlighted. |
| CMP-03 | Cars that are no longer active show "No longer available" and can be removed. |

### 5.5 Sell car (SEL)
| ID | Requirement |
|---|---|
| SEL-01 | "Sell Your Car" opens the 6-step wizard at `/sell-car` (guests are sent to login first). If the user already has drafts, a banner offers to continue one. |
| SEL-02 | Steps: **1 Vehicle** (brand, model, variant, manufacture year, registration year) → **2 Condition** (km, fuel, transmission, owners, engine cc, colour) → **3 Features** (features checklist with ≥ 1 ticked, service history, description) → **4 Photos** (1–10) → **5 Price** (asking price) → **6 Review** (summary plus "I confirm these details are accurate" checkbox). |
| SEL-03 | A progress bar shows the steps. Buttons: Back, Continue, Save Draft, and on step 6, Submit for Review. |
| SEL-04 | Leaving Step 1 (Continue or Save Draft) creates the draft on the server. Each later Continue or Save Draft saves that step's fields. |
| SEL-05 | Photos upload straight away with a progress bar per file. Type and size are checked in the browser first; the server checks again. Each file shows its own error. Photos can be removed and reordered, and the first is the primary. |
| SEL-06 | Submit runs full validation (all fields plus ≥ 1 photo). Status becomes `pending`, and the user sees "Your listing has been submitted for review". |
| SEL-07 | Editing reuses the wizard at `/sell-car/:id`. Any change to an `active`, `inactive` or `rejected` listing, including photo changes, sets it back to `pending`. The UI warns about this before saving. |
| SEL-08 | `sold` listings cannot be edited. |

### 5.6 My listings (LST)
| ID | Requirement |
|---|---|
| LST-01 | `/my-listings` has status tabs (All, Draft, Pending, Active, Inactive, Rejected, Sold) with counts. |
| LST-02 | Each row shows the primary photo, title, price, status badge with message, views, enquiry count and the actions allowed for that status (see §6.2). |
| LST-03 | Rejected listings show the admin's reason. |
| LST-04 | Actions: Continue / Edit, Deactivate, Reactivate, Mark as Sold (confirm dialog), Delete (confirm dialog, soft delete). |

### 5.7 Favourites, recently viewed, dashboard (FAV / DSH)
| ID | Requirement |
|---|---|
| FAV-01 | Heart toggle on cards and the detail page (guests are sent to login). |
| FAV-02 | `/favorites` lists saved cars with the date saved. Unavailable cars show "No longer available" with a Remove button. |
| DSH-01 | `/dashboard` has a **Buying** section (favourites count, my enquiries, recently viewed (last 10)) and a **Selling** section (listings by status, enquiries received, unread messages, a "Sell a car" button). |
| DSH-02 | New users see onboarding cards ("Browse cars", "Sell your first car") instead of empty widgets. |

### 5.8 Enquiries and messages (ENQ)
| ID | Requirement |
|---|---|
| ENQ-01 | "Contact Seller" opens a dialog with the first message (10–1000 characters). Only verified, non-admin users can use it, only on `active` cars they don't own. |
| ENQ-02 | One enquiry per buyer per car. If one exists, the button reads "Open conversation". |
| ENQ-03 | `/my-enquiries` has two tabs, **Sent** (as buyer) and **Received** (as seller), showing car, other party, last message, date, status and unread count. |
| ENQ-04 | The thread page `/my-enquiries/:id` shows messages oldest first, a reply box, and polls every 10 s while open. Opening it marks messages as read. |
| ENQ-05 | The seller can close or reopen a thread. A closed thread accepts no new messages. |
| ENQ-06 | The submit button is disabled while sending, so double clicks don't create duplicates. |

### 5.9 Reports (REP)
| ID | Requirement |
|---|---|
| REP-01 | "Report Listing" dialog: reason (fake listing, wrong price, already sold, spam/fraud, other) plus details (required if the reason is "other", max 500 characters). |
| REP-02 | A user can have only one open report per car. |
| REP-03 | Reports appear in the admin reports queue (§5.10). |

### 5.10 Admin (ADM)
| ID | Requirement |
|---|---|
| ADM-01 | **Overview**: stat cards (total users, active listings, pending approvals, enquiries this week, cars sold, open reports), the pending queue preview and recent activity. |
| ADM-02 | **Analytics** (Recharts) with a date range: new listings per day (line), new users per day (line), active listings by city (bar), by brand (bar), status breakdown (bar). |
| ADM-03 | **Users**: search (name, email), filter (role, verified, blocked), pagination. User detail shows profile, listings and counts. Actions: block with reason, unblock, change role. An admin cannot block or demote themselves. |
| ADM-04 | **Listings**: all listings with filters (status, brand, city, seller, featured) and a "Pending" queue tab. Listing detail shows photos, all fields and seller info. |
| ADM-05 | Listing actions: **Approve**, **Reject** (reason 10–500 characters), **Deactivate** (reason), **Edit** (fields only; status unchanged), **Remove** (soft delete, reason), **Toggle Featured** (active cars only). Every action has a confirm dialog. |
| ADM-06 | **Enquiries**: read-only list with filters (status, date, car) and the thread view. |
| ADM-07 | **Reports**: queue with filters (open, resolved, dismissed). Actions: resolve with note, or dismiss. A link goes to the listing to deactivate or remove it. |
| ADM-08 | **Master data**: brands and models. Add, rename, activate or deactivate. Inactive brands and models disappear from user dropdowns but existing cars keep them. |
| ADM-09 | **Activity log**: read-only, filterable by actor, action and date range. |
| ADM-10 | **CSV export** of users, listings, enquiries and the activity log (current filters applied). |
| ADM-11 | Every admin action writes an `ActivityLog` row. |
| ADM-12 | Blocking a user: login is refused, all their refresh tokens are blacklisted, and their listings are hidden publicly. Unblocking restores everything. |

### 5.11 Static pages (STA)
`/how-it-works`, `/help` (FAQ and contact info), `/terms`, `/privacy`, and a 404 page.

---

## 6. Listing lifecycle

### 6.1 States

| Status | Meaning | Visible publicly? |
|---|---|---|
| `draft` | Being written, not submitted | No |
| `pending` | Submitted, waiting for admin | No |
| `active` | Approved, on sale | **Yes** |
| `inactive` | Hidden by the seller or by an admin | No |
| `rejected` | Admin rejected it with a reason | No |
| `sold` | Seller marked it sold (final) | No |

Soft-deleted cars (`is_deleted = true`) are hidden everywhere except in the admin listings with the "deleted" filter.

### 6.2 Transitions

| From | Action | Who | To | Side effects |
|---|---|---|---|---|
| — | Create (leave step 1) | User | `draft` | — |
| `draft` / `rejected` | Submit (full validation) | Owner | `pending` | `submitted_at` set; activity log |
| `active` / `inactive` / `rejected` | **Any edit** (fields or photos) | Owner | `pending` | Warning shown first; activity log |
| `draft` / `pending` | Edit | Owner | same | — |
| `pending` | Approve | Admin | `active` | `approved_at`; notify seller `listing_approved`; if price < `last_approved_price`, notify favouriters `price_drop`; `last_approved_price = price` |
| `pending` | Reject (reason) | Admin | `rejected` | `reject_reason`; notify seller `listing_rejected` |
| `active` | Deactivate | Owner | `inactive` | — |
| `active` | Deactivate (reason) | Admin | `inactive` | `admin_note`; console email to seller |
| `inactive` | Reactivate | Owner | `active` | Only if no edits since approval; otherwise it must be resubmitted |
| `active` / `inactive` | Mark sold | Owner | `sold` | `sold_at`; open enquiries closed automatically |
| any except `sold` | Delete | Owner | (soft delete) | `is_deleted`, `deleted_at` |
| any | Remove (reason) | Admin | (soft delete) | console email to seller |
| `active` | Toggle featured | Admin | `active` | `is_featured` flipped |

All transitions go through one service, `cars/services/lifecycle.py`. Invalid transitions return
`409 Conflict`, code `invalid_transition`.

### 6.3 Status messages (UI)

| Status | Message |
|---|---|
| Draft | "Your listing is not submitted yet." |
| Pending | "Your listing is awaiting admin review." |
| Active | "Your car is visible to buyers." |
| Inactive | "Your listing is hidden from buyers." |
| Rejected | "Changes are required: {reason}" |
| Sold | "Marked as sold." |

### 6.4 Car field rules (same in Zod and in the DRF serializer)

| Field | Step | Rule |
|---|---|---|
| brand | 1 | Active brand (sent as `model_id`; the brand is derived from it) |
| model_id | 1 | Active model belonging to the brand |
| variant | 1 | 1–50 characters |
| manufacture_year | 1 | 1990 – current year |
| registration_year | 1 | ≥ manufacture_year and ≤ current year |
| km_driven | 2 | Integer 0 – 9,99,999 |
| fuel | 2 | petrol · diesel · cng · lpg · electric · hybrid |
| transmission | 2 | manual · automatic |
| owners | 2 | 1–5 (shown as 1st, 2nd, 3rd, 4th, 5+) |
| engine_cc | 2 | 600–8000. **Hidden and stored as null when fuel = electric.** |
| color | 2 | From the colour list |
| city | 2 | From the city list |
| features | 3 | ≥ 1 from the features list |
| service_history | 3 | full · partial · none |
| description | 3 | 30–2000 characters |
| photos | 4 | 1–10; jpg/png/webp; ≤ 5 MB each |
| price | 5 | Whole rupees, ₹10,000 – ₹5,00,00,000 |
| confirm_accurate | 6 | Must be ticked (frontend only) |

**Draft rule:** only the Step 1 fields are required to create or save a draft. Other fields may be blank
until Submit.

---

## 7. Data model (PostgreSQL)

Every table has `id` (bigint PK), `created_at` and `updated_at` unless noted otherwise.

### accounts_user (custom user, `AUTH_USER_MODEL = "accounts.User"`)
| Column | Type | Notes |
|---|---|---|
| email | varchar unique | `USERNAME_FIELD` |
| full_name | varchar(100) | |
| phone | varchar(10) | Indian mobile `^[6-9]\d{9}$` |
| city | varchar(50) | From the city list |
| avatar | image, null | `media/avatars/` |
| role | enum `user`/`admin` | default `user` |
| is_verified | bool | default false |
| is_blocked | bool | default false |
| block_reason | text, null | |
| is_active / is_staff / password / last_login | Django | `is_staff = true` for admins (Django admin access) |

### catalog_brand
`name` unique, `is_active`. Index: name.

### catalog_carmodel
`brand_id` FK, `name`, `body_type` enum (hatchback, sedan, suv, muv, coupe, convertible, pickup), `is_active`.
Unique (brand, name).

### cars_car
| Column | Type | Notes |
|---|---|---|
| seller_id | FK user | |
| model_id | FK carmodel | brand reached through model |
| variant | varchar(50) | |
| manufacture_year, registration_year | smallint, null in draft | CHECK range |
| km_driven | int, null | |
| fuel, transmission | enum, null | |
| owners | smallint, null | |
| engine_cc | smallint, null | null for electric |
| color, city | varchar, null | |
| features | `ArrayField(varchar)` | default [] |
| service_history | enum, null | |
| description | text | default "" |
| price | int, null | whole rupees; CHECK > 0 |
| last_approved_price | int, null | for price-drop alerts |
| status | enum | default `draft` |
| reject_reason, admin_note | text, null | |
| is_featured | bool | |
| views_count | int | default 0 |
| submitted_at, approved_at, sold_at | timestamptz, null | |
| is_deleted, deleted_at | bool, timestamptz | soft delete |
| search_vector | `SearchVectorField` | brand + model + variant + description; GIN index |

Indexes: (status, city), (model_id, manufacture_year), price, approved_at, seller_id, GIN(search_vector).

### cars_carimage
`car_id` FK (cascade), `image` (resized ≤ 1600 px wide), `thumbnail` (400 px), `sort_order`.
The primary photo is `sort_order = 0`. Max 10 per car, enforced in the service.

### cars_favorite
`user_id`, `car_id`. Unique (user, car).

### cars_carview
`user_id`, `car_id`, `viewed_at`. Unique (user, car); `viewed_at` is updated on each view. Index (user, viewed_at).

### cars_report
`car_id`, `reporter_id`, `reason` enum, `details`, `status` enum (open, resolved, dismissed),
`resolution_note`, `resolved_by_id`, `resolved_at`. Partial unique (car, reporter) where status = open.

### enquiries_enquiry
`car_id`, `buyer_id`, `seller_id`, `status` enum (open, closed), `last_message_at`. Unique (car, buyer).

### enquiries_message
`enquiry_id`, `sender_id`, `body` (1–1000), `is_read`. Index (enquiry_id, created_at).

### notifications_notification
`user_id`, `type` enum (enquiry_new, message_new, listing_approved, listing_rejected, price_drop),
`title`, `body`, `link` (frontend path), `is_read`. Index (user_id, is_read).

### adminpanel_activitylog (`created_at` only)
`actor_id` (null = system), `action` (e.g. `listing.approved`, `user.blocked`, `listing.submitted`),
`target_type`, `target_id`, `meta` jsonb. Index (target_type, target_id), (action), (created_at).

### Fixed lists (served by `GET /api/v1/meta/`)
- **Cities:** Ahmedabad, Bengaluru, Chandigarh, Chennai, Coimbatore, Delhi, Hyderabad, Jaipur, Kochi, Kolkata, Lucknow, Mumbai, Pune
- **Colours:** White, Silver, Grey, Black, Red, Blue, Brown, Beige, Green, Orange, Yellow, Other
- **Features:** air_conditioning, power_steering, power_windows, abs, airbags, central_locking, alloy_wheels, sunroof, touchscreen, android_auto_carplay, reverse_camera, parking_sensors, cruise_control, keyless_entry, climate_control, leather_seats, fog_lamps, rear_ac_vents
- **Fuels, transmissions, body types, service history, owners, report reasons, sort options:** as above

---

## 8. REST API contract

### 8.1 Conventions
- Base URL `http://localhost:8000/api/v1/`, with **trailing slashes**, plural nouns, JSON.
- Auth header `Authorization: Bearer <access>`.
- Pagination: `?page=&page_size=` (cars default 12, admin default 20, max 50). The response is
  `{count, next, previous, results}`.
- Sorting: `?ordering=` with `-created_at`, `price`, `-price`, `-manufacture_year`, `km_driven`.
- Money is a whole-rupee integer. Dates are ISO 8601 UTC.
- Errors always look like `{"error": {"code": "validation_error", "message": "…", "fields": {"email": ["…"]}}}`.
- Status codes: 200, 201, 204, 400 validation, 401 not logged in, 403 forbidden, 404, 409 invalid
  transition or duplicate, 413 file too large, 429 throttled.
- Error codes: `validation_error`, `not_authenticated`, `token_invalid`, `permission_denied`, `not_found`,
  `email_not_verified`, `account_blocked`, `invalid_credentials`, `invalid_transition`, `duplicate`,
  `limit_reached`, `throttled`.
- Throttling: auth endpoints 10/min per IP; everything else uses DRF defaults.

Access legend: **P** public, **U** verified user, **O** owner of the object, **A** admin.

### 8.2 Auth — `/auth/`
| Method | Path | Access | Body → Response |
|---|---|---|---|
| POST | `auth/register/` | P | full_name, email, phone, city, password, confirm_password, accept_terms → 201 `{message}` |
| POST | `auth/verify-email/` | P | token → 200 |
| POST | `auth/resend-verification/` | P | email → 200 (neutral) |
| POST | `auth/login/` | P | email, password → `{access, refresh, user}` |
| POST | `auth/refresh/` | P | refresh → `{access, refresh}` |
| POST | `auth/logout/` | U | refresh → 204 |
| POST | `auth/password-reset/` | P | email → 200 (neutral) |
| POST | `auth/password-reset/confirm/` | P | uid, token, new_password, confirm_password → 200 |
| POST | `auth/change-password/` | U | current_password, new_password, confirm_password → 200 |

### 8.3 Users — `/users/me/`
| Method | Path | Access | Notes |
|---|---|---|---|
| GET / PATCH | `users/me/` | U | full_name, phone, city |
| POST / DELETE | `users/me/avatar/` | U | multipart `avatar` |
| GET | `users/me/listings/?status=` | U | includes status counts |
| GET | `users/me/dashboard/` | U | counts for both dashboard sections |
| GET | `users/me/recently-viewed/` | U | last 10 active cars |

### 8.4 Catalog
| Method | Path | Access |
|---|---|---|
| GET | `brands/` | P (active only) |
| GET | `brands/{id}/models/` | P (active only) |
| GET | `meta/` | P (all fixed lists) |

### 8.5 Cars
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `cars/` | P | Card fields only. Filters: `q, brand, model, min_price, max_price, min_year, max_year, fuel (comma list), transmission, min_km, max_km, owners, body_type, city, ordering` |
| GET | `cars/featured/` | P | up to 6; falls back to newest |
| GET | `cars/compare/?ids=1,2,3` | P | guests get `{id, title, year, price, primary_image, status}`; users get full specs |
| GET | `cars/{id}/` | U | full detail; records a view; `seller_contact` null unless allowed |
| GET | `cars/{id}/similar/` | U | up to 6 |
| POST | `cars/` | U (not admin) | Step 1 fields → 201 draft |
| PATCH | `cars/{id}/` | O | partial; may move the status to `pending` (§6.2) |
| DELETE | `cars/{id}/` | O | soft delete → 204 |
| POST | `cars/{id}/submit/` | O | full validation → `pending` |
| POST | `cars/{id}/deactivate/` · `reactivate/` · `mark-sold/` | O | lifecycle |
| POST | `cars/{id}/images/` | O | multipart `images[]` (one or many) |
| DELETE | `cars/{id}/images/{image_id}/` | O | |
| PUT | `cars/{id}/images/order/` | O | `{order: [image_ids]}`; first = primary |
| POST | `cars/{id}/report/` | U | reason, details |

**Car card shape** (list, featured, similar):
```json
{ "id": 101, "title": "Hyundai Creta SX", "brand": "Hyundai", "model": "Creta", "variant": "SX",
  "manufacture_year": 2022, "km_driven": 45000, "fuel": "diesel", "transmission": "manual",
  "city": "Chennai", "price": 850000, "primary_image": "http://localhost:8000/media/cars/101/a_thumb.webp",
  "is_featured": true, "is_verified": true, "approved_at": "2026-11-20T09:30:00Z" }
```

**Detail** adds: `model_id, brand_id, body_type, registration_year, owners, engine_cc, color, features[],
service_history, description, images[{id, url, thumbnail, sort_order}], views_count, status,
seller {first_name, city, member_since}, seller_contact {phone, email} | null, is_favorited, my_enquiry_id,
is_owner`, and for owners also `reject_reason, admin_note, submitted_at`.

### 8.6 Favourites
| Method | Path | Access |
|---|---|---|
| GET | `favorites/` | U (paginated; includes `is_available`) |
| GET | `favorites/ids/` | U (array of car ids, for heart state) |
| POST | `favorites/` | U (`car_id`; 409 if it already exists) |
| DELETE | `favorites/{car_id}/` | U |

### 8.7 Enquiries
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `enquiries/?box=sent\|received` | U | with `unread_count`, `last_message` |
| POST | `enquiries/` | U | `car_id, message` → 201 (409 if it already exists, with `enquiry_id`) |
| GET | `enquiries/{id}/` | participant | |
| GET / POST | `enquiries/{id}/messages/` | participant | POST `{body}`; 409 if closed |
| POST | `enquiries/{id}/read/` | participant | marks the other party's messages read |
| POST | `enquiries/{id}/close/` · `reopen/` | seller | |

### 8.8 Notifications
| Method | Path | Access |
|---|---|---|
| GET | `notifications/` | U (paginated, newest first) |
| GET | `notifications/unread-count/` | U → `{count}` |
| POST | `notifications/{id}/read/` · `notifications/read-all/` | U |

### 8.9 Admin — `/admin/` (role = admin, everything else gets 403)
| Method | Path | Notes |
|---|---|---|
| GET | `admin/stats/` | overview cards |
| GET | `admin/analytics/?from=&to=` | chart series |
| GET | `admin/users/?q=&role=&verified=&blocked=` | |
| GET / PATCH | `admin/users/{id}/` | PATCH `role` only |
| POST | `admin/users/{id}/block/` (reason) · `unblock/` | |
| GET | `admin/cars/?status=&brand=&city=&seller=&featured=&deleted=` | |
| GET / PATCH / DELETE | `admin/cars/{id}/` | DELETE needs `{reason}` |
| POST | `admin/cars/{id}/approve/` · `reject/` (reason) · `deactivate/` (reason) · `feature/` | |
| GET | `admin/enquiries/` · `admin/enquiries/{id}/` | read-only, with messages |
| GET | `admin/reports/?status=` | |
| POST | `admin/reports/{id}/resolve/` (note) · `dismiss/` (note) | |
| GET / POST | `admin/brands/` · PATCH `admin/brands/{id}/` | |
| GET / POST | `admin/models/?brand=` · PATCH `admin/models/{id}/` | |
| GET | `admin/activity/?actor=&action=&from=&to=` | |
| GET | `admin/users/export/` · `admin/cars/export/` · `admin/enquiries/export/` · `admin/activity/export/` (same filters as each table) | `text/csv` download (UTF-8 with BOM, opens in Excel) |

---

## 9. Notifications

| Type | Sent to | When | Link |
|---|---|---|---|
| `enquiry_new` | Seller | Buyer creates an enquiry | `/my-enquiries/:id` |
| `message_new` | Other participant | New message (at most 1 unread `message_new` per thread; it is updated rather than duplicated) | `/my-enquiries/:id` |
| `listing_approved` | Seller | Admin approves | `/cars/:id` |
| `listing_rejected` | Seller | Admin rejects | `/my-listings?status=rejected` |
| `price_drop` | Users who favourited it | Approved price is lower than `last_approved_price` | `/cars/:id` |

Created through `notifications/services.py → notify(user, type, title, body, link)`.
Frontend: the bell shows the unread count (polled every 30 s and on route change). The dropdown shows the
latest 5, there's a "Mark all read" button, and a "View all" link goes to `/notifications`.

Console emails (printed): verification, password reset, listing rejected/deactivated/removed by admin,
account blocked.

---

## 10. Frontend

### 10.1 Routes

| Route | Access | Page |
|---|---|---|
| `/` | Public | Home |
| `/cars` | Public | Browse, search and filters |
| `/cars/:id` | **User** | Car details |
| `/compare` | Public (limited) / User (full) | Compare |
| `/login`, `/register` | Guest only | Auth |
| `/verify-email?token=` | Public | Verification result and resend |
| `/forgot-password`, `/reset-password?uid=&token=` | Guest only | Recovery |
| `/sell-car`, `/sell-car/:id` | User | 6-step wizard (new / continue / edit) |
| `/dashboard` | User | Dashboard |
| `/my-listings` | User | My listings |
| `/favorites` | User | Favourites |
| `/my-enquiries`, `/my-enquiries/:id` | User | Inbox, thread |
| `/notifications` | User | All notifications |
| `/profile` | User | Profile, avatar, change password |
| `/admin` | Admin | Overview |
| `/admin/analytics` | Admin | Charts |
| `/admin/listings`, `/admin/listings/:id` | Admin | Moderation |
| `/admin/users`, `/admin/users/:id` | Admin | Users |
| `/admin/enquiries`, `/admin/enquiries/:id` | Admin | Enquiries |
| `/admin/reports` | Admin | Reports |
| `/admin/master-data` | Admin | Brands and models |
| `/admin/activity` | Admin | Activity log and export |
| `/how-it-works`, `/help`, `/terms`, `/privacy` | Public | Static |
| `*` | Public | 404 |

Guards:
- `ProtectedRoute` sends visitors to `/login?next=<path>`.
- `GuestOnlyRoute` sends logged-in users to `/`.
- `AdminRoute` sends non-admins to `/` with a "You do not have permission" toast.
- Admins visiting `/sell-car` see a "not available to admins" message.

### 10.2 Auth flow
- `AuthContext` holds `user`, `isAuthenticated`, `isAdmin`, `login()`, `logout()`, `refreshUser()`.
  On app load, if tokens exist, it calls `GET /users/me/`.
- `axiosClient`: request interceptor adds the Bearer token. Response interceptor on 401 does one refresh
  (requests waiting during the refresh are queued), retries, and if the refresh fails it clears the tokens
  and redirects to `/login` with "Your session has expired. Please sign in again."
- Login error `email_not_verified` shows the "Resend verification email" action.

### 10.3 Forms (React Hook Form + Zod)
Zod schemas live in `src/schemas/`:
- `auth.js`: register, login, forgot, reset, changePassword, profile
- `car.js`: `step1Schema` through `step5Schema`, `draftSchema = step1Schema`, `submitSchema` (merged plus a photos count check)
- `enquiry.js`, `report.js`, `admin.js` (reject/block/deactivate reason, brand, model)

Server field errors (`error.fields`) are mapped back to the form with `setError`. Valid data stays in the
form when an error happens.

### 10.4 Data hooks
`useFetch(fn, deps)` returns `{data, loading, error, refetch}` and cancels with AbortController.
Feature hooks wrap it: `useCars(params)`, `useCar(id)`, `useBrands()`, `useMeta()` (cached in a module-level
variable), `useFavorites()`, `useEnquiries(box)`, `usePolling(fn, ms)`, `useCompare()` (localStorage),
`useQueryParams()` (URL ⇄ filter object).

### 10.5 Reusable components
- **Layout:** AppHeader (logo, search, nav, bell, profile menu, mobile drawer), AppFooter, AdminLayout + AdminSidebar, PageContainer
- **Common:** Button (primary/secondary/danger/ghost), Input, Select, MultiSelect, Checkbox, Textarea, PriceInput, Modal, ConfirmDialog, Toast/ToastProvider, Loader, Skeleton, EmptyState, ErrorState (with retry), Pagination, Tabs, Badge, StatusBadge, DataTable, StatCard, ChartCard, Stepper, FileUploader, ImageLightbox
- **Car:** CarCard, CarGrid, CarGallery, CarSpecList, FavoriteButton, CompareButton, CompareBar, FilterSidebar (a drawer on mobile), ContactSellerDialog, ReportDialog

### 10.6 Page states (every page)
| State | Behaviour |
|---|---|
| Loading | Skeletons for lists and cards, spinner for actions, buttons disabled |
| Empty | Message plus a next action ("No cars match these filters." → Clear filters) |
| Validation | Field-level messages, entered data kept |
| 401 | Refresh, then redirect to login |
| 403 | "You do not have permission to access this page." |
| 404 | Not-found page or inline "This car is no longer available." |
| Server error | "We couldn't load this page." with a Try again button |
| Success | Toast plus the UI updates |

### 10.7 Formatting
- Prices use Indian grouping: `₹8,50,000`. Short form for budget filters: `₹8.5 L`, `₹1.2 Cr`.
- Km: `45,000 km`. Dates: `27 Nov 2026`. Relative time in messages ("5 min ago").

---

## 11. Design system (from the supplied home-page screenshot)

| Token | Value |
|---|---|
| Page background | slate-50 `#F8FAFC` |
| Header background | sky-100 `#E0F2FE`; logo "AUROBOTIX" extra-bold black, with "AUTO MARKETPLACE" small caps next to it |
| Primary dark (buttons) | slate-900 `#0F172A`, white text, rounded-md |
| Hero | rounded-2xl gradient from `#0F172A` to blue-700 `#1D4ED8`; small eyebrow text in light blue uppercase; H1 white with the second line in blue-200 `#BFDBFE`; white "Explore Cars →" button |
| Trust strip | amber-50 background, amber-200 border, three centred items with dividers: "Find the right used car · Buy with confidence · Sell your car" |
| Quick-search cards | 4 white cards, rounded-xl, light border, label above control |
| Car card | white, rounded-xl, border slate-200, light shadow; image top (aspect 16:9, cover); "Verified Listing" pill (emerald-100 background, emerald-700 text) over the image; meta "2022 · Used Car" in xs slate-500; title bold; "Chennai · Petrol" in slate-500; divider; price bold slate-900 on the left; dark "View Details" button on the right |
| CTA cards | "Compare Cars" on violet-50 with violet-200 border (replaces AI Price Insight); "Sell Your Car" on emerald-50 with emerald-200 border; each has an icon, title, one-line text and a dark button |
| Font | Inter (body), weights 400/600/800; headings extra-bold |
| Spacing / width | 8-px grid; content max-width 1120 px; section gap 32–48 px |
| Status colours | draft slate, pending amber, active emerald, inactive gray, rejected rose, sold blue. Always with a text label. |
| Breakpoints | mobile < 768 (1 column, hamburger), tablet 768–1023 (2 columns, filter drawer), desktop ≥ 1024 (3–4 columns, filter sidebar) |

Header links: Home, Buy Cars, Sell Your Car, Compare (with count). When logged in: Favourites, bell, and a
profile menu (Dashboard, My Listings, My Enquiries, Profile, Admin if admin, Logout). Logged out: a
"Login / Register" dark button.

Accessibility basics: labels on every input, visible focus rings, alt text on car images
(`"2022 Hyundai Creta SX"`), keyboard-operable dialogs with focus trap and Esc, status never shown by colour alone.

---

## 12. Non-functional requirements (internal project level)

| Area | Target |
|---|---|
| Security | Passwords hashed (Django PBKDF2) with validators (min 8, not all numeric, not common). Every permission enforced on the server, with object-level checks. CORS allows only `http://localhost:5173`. Uploads validated by content (Pillow) and renamed with a UUID. No secrets in git (`.env`). No `dangerouslySetInnerHTML`. |
| Performance | `select_related` / `prefetch_related` on every list (no N+1, checked in tests with `django_assert_max_num_queries`); indexes from §7; thumbnails on cards; images lazy-loaded |
| Responsive | Works at 360, 768 and 1280 px |
| Quality | ESLint + Prettier (frontend); black + flake8 (backend); README per folder |
| Docs | Swagger at `/api/docs/`; README with Windows setup steps |

---

## 13. Testing strategy

| Layer | Tool | What | Target |
|---|---|---|---|
| Backend unit | pytest-django, factory-boy | models (constraints), serializers (validation rules from §6.4), lifecycle service (every transition in §6.2), permissions, notification service, utils | — |
| Backend integration | pytest-django + DRF `APIClient` against a real PostgreSQL test DB | every endpoint: success, 400, 401, 403, 404/409 where relevant; filters alone and combined; ownership (user B can't edit user A's car); admin-only 403; query counts | **≥ 80% coverage** (`pytest --cov`) |
| Frontend unit / component | Vitest + React Testing Library + MSW | Zod schemas, utils (formatPrice), hooks (useCompare, useQueryParams), components (CarCard, FilterSidebar, Stepper, FileUploader), pages with mocked API (login, register, wizard steps, browse filters → URL) | key flows covered |
| Functional / E2E | Playwright (Chromium plus a mobile viewport) against Django (test settings, seeded DB) and Vite | the scenarios below | all pass |

### E2E scenarios
| ID | Scenario | Expected |
|---|---|---|
| E2E-01 | Register → open the verification link (read from the test email outbox endpoint) → log in | Lands on home with name in the header |
| E2E-02 | Log in before verifying | Refused with a resend option |
| E2E-03 | Forgot → reset password → log in with the new password | Works; the old password fails |
| E2E-04 | Guest filters by brand, price and city, sorts by price, reloads | Results match; URL keeps filters |
| E2E-05 | Guest clicks View Details → login → returns to the car | Detail page shows |
| E2E-06 | Guest compares 3 cars, then logs in | Price only, then full specs |
| E2E-07 | User saves a draft at step 1, leaves, continues from the banner, completes all 6 steps with 3 photos, submits | Status Pending in My Listings |
| E2E-08 | Wizard rejects a 6 MB file and a `.gif` | Per-file errors; other photos kept |
| E2E-09 | Admin approves the listing | Appears publicly with the Verified badge; seller gets `listing_approved` |
| E2E-10 | Admin rejects with a reason → seller edits → resubmits | Seller sees the reason; status Pending |
| E2E-11 | Seller edits an active listing | Warning shown; becomes Pending; disappears from search |
| E2E-12 | Buyer favourites → seller lowers price → admin approves | Buyer gets `price_drop` |
| E2E-13 | Buyer sends an enquiry → seller contact revealed → seller replies | Seller notified; buyer sees the reply within 10 s |
| E2E-14 | Seller closes the thread | Buyer can't reply |
| E2E-15 | Seller deactivates → reactivates; marks sold | Hidden, then visible; sold leaves search and shows as Sold |
| E2E-16 | Buyer reports a listing → admin resolves it | Report status updated; activity logged |
| E2E-17 | Admin blocks a user → user tries to log in; admin unblocks | Refused and listings hidden; then restored |
| E2E-18 | Admin adds a brand and model, then deactivates them | Appears in, then disappears from, the sell wizard dropdown |
| E2E-19 | Admin exports listings as CSV | File downloads with the right header row |
| E2E-20 | Non-admin opens `/admin` | Redirected; API returns 403 |
| E2E-21 | Mobile viewport: home → browse (filter drawer) → detail → enquiry | Usable, nothing overflows |

To let E2E tests read verification and reset links, the **test settings** use Django's `locmem` email
backend plus a test-only endpoint, `GET /api/v1/test/outbox/`. It is enabled only when
`ENABLE_TEST_ENDPOINTS=True`.

---

## 14. Seed data (`python manage.py seed_data [--reset]`)

- 1 admin: `admin@aurobotix.test` / `Admin@12345`
- 10 verified users: `user1@aurobotix.test` … `user10@aurobotix.test` / `User@12345`, plus 1 unverified user and 1 blocked user
- 15 brands and about 60 models, with realistic Indian-market names (Maruti Suzuki, Hyundai, Tata, Mahindra, Honda, Toyota, Kia, MG, Renault, Skoda, Volkswagen, Ford, Nissan, Jeep, BMW)
- About 80 cars spread across statuses (about 55 active, 6 featured, plus pending, draft, rejected, inactive and sold) and the 13 cities, with realistic prices and km
- 2–4 placeholder images per car, generated with Pillow (a coloured gradient with "Brand Model Year" text), saved to `media/`
- Sample favourites, views, enquiries with messages, reports and notifications
- Idempotent: `--reset` wipes the seeded data first

---

## 15. Local setup summary (Windows 11, PowerShell)

```powershell
# database (once)
psql -U postgres -c "CREATE DATABASE aurobotix;"
psql -U postgres -c "CREATE USER aurobotix WITH PASSWORD 'aurobotix' CREATEDB;"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE aurobotix TO aurobotix;"
psql -U postgres -d aurobotix -c "GRANT ALL ON SCHEMA public TO aurobotix;"

# backend
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_data
python manage.py runserver          # http://localhost:8000/api/docs/

# frontend
cd frontend
npm install
copy .env.example .env              # VITE_API_BASE_URL=http://localhost:8000/api/v1
npm run dev                         # http://localhost:5173

# tests
pytest --cov                        # backend
npm run test                        # frontend unit/component
npx playwright test                 # functional E2E (both servers running)
```
