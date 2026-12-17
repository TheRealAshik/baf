# BAF Examine — Selection Portal

A Vite + React portal for Google-authenticated, date-wise selection collection. Each exam date has a maximum capacity of 20. A signed-in Google account can submit once per date; the Firestore transaction prevents concurrent submissions from exceeding capacity.

## 1. Connect Firebase

Create or select a Firebase project, register a Web app, and copy its configuration into Vercel Project → Settings → Environment Variables:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`
- Optional: `VITE_FIREBASE_STORAGE_BUCKET`
- Optional: `VITE_FIREBASE_MESSAGING_SENDER_ID`

These are Firebase web-app configuration values, not service-account credentials. Never put a Firebase Admin SDK private key in a `VITE_*` variable.

In Firebase Console:
1. Authentication → Sign-in method → enable Google.
2. Authentication → Settings → Authorized domains → add `baf-pied.vercel.app` (and any custom domain you use).
3. Firestore Database → create a database.
4. Firestore → Rules → publish the contents of `firestore.rules`.

## 2. Configure exam dates

Set `VITE_EXAM_DATES` in Vercel as a JSON array of ISO dates, for example:

```json
["2027-01-10", "2027-01-12", "2027-01-15"]
```

Only the dates supplied here are shown. Dates must use YYYY-MM-DD format. After changing any `VITE_*` variable, redeploy so Vite includes the updated values.

## 3. Deploy

Vercel uses the Vite framework, `npm run build`, and `dist` as the output directory. Pushing to `main` triggers the production deployment.

## Data model

- `examDates/{YYYY-MM-DD}`: date and total selected count (0–20).
- `examDates/{YYYY-MM-DD}/selections/{uid}`: one immutable submission per Google account and date.

The submission runs as a Firestore transaction and checks capacity before incrementing the count. The included Firestore rules restrict users to creating their own single selection document and enforce the 20-person limit.

## Local development

```bash
cp .env.example .env.local
npm install
npm run dev
```

Fill in the Firebase web configuration and date list in `.env.local` before testing authentication and submissions.