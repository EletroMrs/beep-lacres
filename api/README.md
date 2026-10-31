# API — Supabase

Database: `lacres` (`eykooxgvszsxscztoksi`, São Paulo).

## Local development

1. `npm install` in `api/`.
2. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `MASTER_PASSWORD` in the ignored `.dev.vars` file.
3. Run `npm run dev` in `api/` (http://127.0.0.1:8787).
4. Run `npm run dev` in the repository root. `.env.development.local` points the frontend to this local API.

## User access

The overview is public. Creating an order or entering a protected page opens a user-login dialog over the current screen. Accounts have a display name, username, password and profile. The dialog supports manual entry and quick selection grouped by profile. There is no employee-number field.

The password-session migration initializes existing users to the requested password `1234` once. Passwords are hashed using bcrypt through pgcrypto. Only administrators/supervisors can create users, edit usernames/profiles, activate/deactivate access or reset passwords in Cadastros. Blank password during editing preserves the current password. Updating passwords, roles or active status revokes that user's sessions immediately.

Login produces a random 256-bit opaque token. Only its SHA-256 digest is stored in `user_sessions`; the browser keeps the token in sessionStorage. Sessions expire after 15 minutes of inactivity and after 24 hours at the latest. Actual UI activity sends a throttled heartbeat. Background GET polling does not renew inactivity. Logout removes the server session and returns to the public overview. Failed account switching preserves the currently logged-in account. Successful switching revokes the old session.

API identity comes exclusively from the verified server session. Legacy actor headers and old master tokens alone do not authenticate a user. Cadastros and base-data mutations are administrator-only. Leadership can execute leadership release and has no Cadastros access. Existing order-creation privileges for leadership remain intact. Administrator-only order unlock still requires the internal master confirmation and a recorded justification.

## Workflow and database

Exactly three lower seals and three upper seals are required. The `tt_action` database function serializes mutations with an order row lock, validates role/stage prerequisites, and writes audit atomically. Divergences block progress. Only an administrator can restore the interrupted stage with justification. Driver name/RG and Portaria rechecking are one final stage, restricted to Portaria/admin. No signatures are required. Portaria must rescan the three actually applied lower seals before final release. Finished orders reject modifications.

Migrations are versioned in `../supabase/migrations/` and applied via the Management API. RLS is enabled on all application/session tables; browser roles have no direct access. The server credential is never sent to the frontend.

## Verification

- `npm run typecheck` in `api/`.
- `python3 api/tests/workflow.py` from the repository root tests the API against the hosted database. It creates and cleans only its own fixtures, including sessions, password changes and expiry.
- `npm run build` in the repository root.

## Publication

Configure backend secrets with `wrangler secret put`, set frontend `VITE_API_URL` and configure CORS. Local development binds to localhost. No deployment was performed.

## Responsiveness

See [performance notes](../docs/PERFORMANCE.md). Order reads use relational queries; operational writes return committed order detail. Dashboard/history use a summary projection. Client state is isolated by session, and account changes use SPA navigation. `node api/tests/order-cache.test.mjs` validates shared reads, stale responses and session isolation.

## Seal capture

Registration accepts `seal_number` and `entry_method` (`KEYBOARD`/`CAMERA`), with no physical position or manual justification. The UI requires confirmation for registration only. Verification and application consume a number directly. `application_stage` records whether an unused registered seal was applied in the lower or upper step; three are required in each step. Gate checks match the actual lower-stage seals. Existing position identifiers are internal stable keys with no physical meaning for new registrations.

`seal_registry` permanently reserves normalized numbers, including after draft removal/order cancellation or deletion. An insert/update trigger enforces reservation across concurrent requests; ordinary API operations never delete reservations. Tests explicitly remove only reservations belonging to their own temporary orders.


## Production updates

See [current workflow](../docs/WORKFLOW.md) for calendar-based hygiene expiration (three months, expired on due date), mandatory admin certificate renewal, leadership handoff, and multi-operator loading pauses/resumptions. These prerequisites are checked transactionally in Supabase, not just in UI controls.

`seal_colors` is admin-managed; each order stores a snapshot of its selected name/hex before seal registration. Active overview queries exclude finished/canceled records. History and per-order audit read all pages. Order timestamps use server time; loading events and audit preserve actor names/profiles. Driver signature images are excluded from detail and summary projections.

`node --test api/tests/dates.test.mjs api/tests/order-cache.test.mjs` verifies date arithmetic and cache behavior. The full integration workflow also checks mandatory colors, color permissions, merged driver/gate without signatures, active-list/archive membership, hygiene renewal and multi-operator loading history. It cleans its own temporary colors, orders, reservations and accounts.
