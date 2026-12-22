# JR ECO GREEN — Free-tier Android API

This package supersedes the paid Render/SQLite backend uploaded earlier. It
keeps the Android UI and Node.js/Express API but uses a private Supabase
PostgreSQL database over HTTPS. Render's free filesystem is never used for
customer data. No company website, domain or SMTP credentials are needed.

## Limits

This is a **free-tier testing configuration**, not a guaranteed production
service. Render can spin down idle services; Supabase free projects can pause
after inactivity, and free quotas or provider policy changes can interrupt
availability. Free plans generally lack production SLA and automatic database
backups. Do not accept real customer enquiries until database access, backup
and deletion procedures, privacy disclosures, live submission and Android
network-failure tests have been confirmed. Review the actual zero-cost plan
on each dashboard; do not start any paid service unintentionally.

## 1. Upload the replacement files to GitHub

Extract this ZIP. Upload its CONTENTS directly to the root of the main branch
of your existing Jr-Eco-Green repository. Commit the changes, including
render.yaml, package.json, package-lock.json, src/, scripts/, supabase/ and test/.
These replace the previous backend versions while retaining the existing
repository README.md. No ZIP file should be uploaded as a deployment source.

The new render.yaml uses plan: free and has no persistent disk or paid database.
The existing paid Blueprint preview should not be applied. No real credentials
are in the archive.

## 2. Set up a free Supabase project

Use a dedicated JR ECO GREEN project in a Supabase organization with a Free
plan, ideally Singapore if available. Create the project only after confirming
its plan costs $0. Keep the database password and keys private. In its SQL
Editor, run the contents of supabase/migrations/001_jr_enquiries.sql. This
creates one private table and a restricted function for idempotent writes.

The server uses a separate secret key (sb_secret_...) solely on the backend.
Find the project URL in the project's Connect dialog, and a server secret key
in Settings > API Keys. Do NOT use the publishable key, post the secret in chat,
commit it to Github, or include it in the Android app. Copy it directly to
Render's protected environment-variable field. Give the key a distinct name
for this server if the provider supports it.

## 3. Render deployment

Create or retry the Blueprint using the updated main branch and render.yaml.
Review the plan: one Free Node service in Singapore, no separate datastore
and no disk. Do not apply it if there is any charge.

At approval, provide these two values in the Dashboard's prompted fields:

- SUPABASE_URL: your actual https://<project-ref>.supabase.co project URL
- SUPABASE_SECRET_KEY: the Supabase server-only secret key

The service won't start unless it can read the private table using those
settings. The remaining environment values in the Blueprint are non-secret.

Once the Render deployment shows live, copy the real HTTPS onrender.com
service URL. The root path deliberately returns 404; /api/health returns a
minimal API identity. There is no website hosted by Render.

## 4. Verify and connect Android

Run npm run verify -- https://<real-render-host> only after deployment.
This checks service identity, TLS, CORS, invalid submissions and private routes
without creating an enquiry. After that, submit clearly labeled synthetic
test data and verify that only one record exists for the same request key in
the authorized Supabase dashboard. Delete only the synthetic test record later.

In the Android project:
- npm run app:configure -- https://<real-render-host>
- npm run android:sync
- rebuild in Android Studio, test on a real device, sign AAB with company key.

Free-tier cold starts may take a minute or more. The pending Android rebuild
increases the request timeout to 120 seconds and keeps the form data after
a failed or unconfirmed request. Retry with the same payload/key preserves
idempotency while the same form session is open.

## 5. Read enquiries privately

Sign into Supabase with an authorized company account and use the Table Editor
for public.jr_enquiries. The table is exposed to the backend's service role only:
anonymous and ordinary authenticated clients have neither read nor write access.
Do not expose public read endpoints, share customer exports without approval,
or include keys in the mobile app. CORS is NOT authentication; public submission
requires input validation, idempotency, rate limiting and launch abuse monitoring.
The conservative proxy config may group multiple callers behind a shared proxy;
verify Render's proxy path and adjust before accepting real traffic.

## Tests executed

- Six local HTTP integration tests with mocked Supabase REST transport passed:
  fail-closed configuration, API-only routing, private reads, CORS, validation,
  async success, duplicate and conflict, upstream failure, malformed reply.
- The SQL migration was applied (and reapplied) to a local PostgreSQL engine;
  unique row, idempotent retry, conflicting payload, constraints, and anonymous
  and authenticated role access denials were verified.
- render.yaml passes the Render published JSON Schema validation.
- No actual hosted Supabase project or Render service has been connected to
  this configuration yet. Live deployment, actual provider settings, and
  real device testing remain pending.
