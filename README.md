# Direction

Multi-user React PWA with open email/password registration. One Node 26 process serves the Vite build and Hono API. MongoDB Atlas stores a separate account and versioned personal data document for each user in direction_trial. The separate Flutter client, Google login, public profiles, and publishing are deferred.

## Run on a Mac

Use Node 26 and npm. Run from the project root.

```sh
nvm use
npm ci
npm run build
npm test
npm start
```

Development reads MONGODB_URI from the environment or extracts the SRV URI from the existing example.env.md. Production only uses environment variables. Never commit the credentials or include them in an image. Database users need read/write and index permissions on their own database. Rotate any previously shared credentials.

Visit http://localhost:3000 on the Mac. Choose Sign up to create an account. The development server binds to loopback. For separate development data use MONGODB_DB=direction_local npm start. Rebuild after editing UI files.

## Before public release

The current trial supports 4–6 character passwords at the user's request. These are weak for internet-facing accounts. Strengthen password requirements, add email verification and implement password recovery before wider release. There is no outgoing email service yet. See [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

## Deploy

Use one Linux Docker host behind a TLS reverse proxy. Allow that host's outbound IP in Atlas. Create a private .env file with mode 600 using .env.example as a guide. Set MONGODB_URI, MONGODB_DB=direction_trial, APP_ORIGIN equal to the exact HTTPS origin with no trailing slash, and PORT=3000. Alternatively use the host's secret manager. Do not put secrets in Vite variables. No persistent SQLite volume is used.

```sh
docker build -t direction .
docker run -d --name direction --restart unless-stopped --env-file .env -p 127.0.0.1:3000:3000 direction
```

Proxy the HTTPS origin to 127.0.0.1:3000. Limit request bodies to 5 MB. Avoid caching /api, / and /sw.js. Check /health returns ok. Production rejects missing or insecure APP_ORIGIN. Set TRUST_PROXY=1 only if the service is exclusively behind a trusted proxy which overwrites X-Real-IP with the client address. Without this, the IP limit applies to the proxy as a whole.

## First use

1. Open the app and choose **New to Direction? Sign up**. Enter your email and password. On subsequent visits use **Sign in** from any browser. Existing accounts retain their records.
2. Optionally install the app from Safari using Share → Add to Home Screen. Sign in again if prompted.
3. Confirm the prayer location, timezone, mosque offsets and Friday time in Settings before recording activities. Default coordinates are Kozhikode. Ameen’s Day is preloaded and editable. The first edit on a day saves its timetable. Later changes apply to days without records.
4. Tap a circle to complete. Tap a title for optional details, Quran bookmark or exercise timer. Close the app only after Saved for an online write. Check Today in airplane mode after the initial online load. Sync resumes while the app is open.
5. Review the last seven days on Friday. Look at the history in Direction after 30 days.

Sessions last 30 days. Sign-out clears the active account's cached data and revokes only that browser session. Other devices remain signed in. Sessions are stored separately and expire automatically. The API derives the user from the session cookie. Each state update also checks the active account identifier and revision to prevent accidental cross-account writes and conflicting edits.

## Backup and restore

Settings → Export JSON downloads private personal data, excluding passwords, device tokens and sessions. Store an independent copy securely. For a restore, first export current data, choose Restore JSON, select the backup and confirm replacement. Wait for Saved and reopen the app. Invalid documents fail schema validation.

The server checks hourly and at startup for a daily UTC snapshot and keeps seven dates per active account in the backups collection. These copies share the same Atlas cluster. They cannot protect against losing that cluster. For a server snapshot, verify the user_id matches the intended account and export the selected document's data field alone as plain JSON, then use Restore JSON. Keep independent encrypted exports or enable Atlas backups for disaster recovery.

## Testing and limits

npm test covers local midnight, prayer offsets, Friday, overlaps, isolated template copies and JSON round trips. For integration testing, install Chromium with npx playwright install chromium, build, and run node tests/browser.mjs. CHROME_PATH may point to an existing Chromium executable. The script creates and drops a random direction_smoke_ database and requires permission for that disposable database. It tests mobile layout, registration, offline sync, restart, review, restore, logout, re-login concurrent browser sessions, duplicate email rejection and account isolation.

This prototype uses one revision-checked document per account and account-specific localStorage. Offline records are readable to someone with access to the unlocked browser until sign-out. Changes made offline are not backed up until sync. Avoid editing from multiple tabs. A conflict prompts before discarding local changes. Export first if unsure. The 5 MB request cap and browser storage quota limit history. Scheduled blocks do not create iOS alarms. Confirm local prayer times with your mosque. Test on a physical iPhone before relying on the schedule.

## Interface and product trial

See [30-day trial and package comparison](docs/product-trial.md). The React interface uses Konsta in iOS mode, Lucide, and an Apple system font with a bundled Inter fallback. Run `node scripts/sky.mjs` to regenerate the original landscape assets. The plus button adds a dated activity without editing the template. The Reflection tab provides a shortcut to the nightly questions. Yesterday’s suggested change is available until you write an intention.

## Reminders

In Settings → Reminders, enable notifications separately on each device, then use Send test alert. On iPhone, open the Render URL in Safari, use Share → Add to Home Screen and open the installed app before enabling notifications. Allow permission when prompted. Task titles are shown on the lock screen. Signing out removes the current session’s subscription. Re-enable after a new sign-in.

While the page is open, Direction checks the local timetable every five seconds and shows unfinished activities in Today. The server checks subscriptions every 15 seconds while running. Each incomplete block gets a start reminder, with a single follow-up for non-worship activities still open at the scheduled end. A short grace window avoids sending a backlog after sleep. Offline ticks cannot suppress server alerts until synced. No push service guarantees exact delivery. Render Free sleeps after inactivity and can miss notifications. Use an independent alarm for time-critical events.

Push keys are generated once per origin and stored server-side in MongoDB. No push secrets belong in Git. On Render the service uses RENDER_EXTERNAL_URL by default. For a custom domain set APP_ORIGIN to the exact HTTPS origin. Configure MONGODB_URI as a secret. MONGODB_DB defaults to direction_trial.

## GitHub Pages and Render

Run `npm run pages` and publish only dist/pages to the gh-pages branch. This public frontend runs a temporary interactive example with no credentials or saved personal records. The Open app button takes people to Render, where authentication, data and notifications share one HTTPS origin. Render uses the main branch Dockerfile. With a public Git repository connection, use Manual Deploy after pushing new code.
