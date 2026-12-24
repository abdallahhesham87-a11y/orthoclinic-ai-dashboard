# Gmail API OAuth 2.0 Setup (OrthoClinic AI)

This guide configures direct, free Gmail API email sending for OrthoClinic AI red-flag alerts **without** modifying the existing Google Sheets Service Account integration (`GOOGLE_SERVICE_ACCOUNT_JSON`).

## 1. Enable the Gmail API
1. Open the existing OrthoClinic AI Google Cloud project in [Google Cloud Console](https://console.cloud.google.com/apis/library/gmail.googleapis.com).
2. Enable **Gmail API**.
3. Leave the existing Google Sheets API and Service Account untouched.

## 2. Configure the OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen**.
2. Choose **External** (or Internal if using Google Workspace) and fill in the app name (`OrthoClinic AI`) and clinic owner email.
3. Add **only** this least-privilege scope:
   ```
   https://www.googleapis.com/auth/gmail.send
   ```
4. If the app stays in **Testing** mode, add the clinic owner's Gmail address under **Test users**.
   - **Important:** Google expires Testing-mode refresh tokens after 7 days unless published to Production.

## 3. Create / Update the OAuth 2.0 Web Application Client
Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application**.

- **Authorized JavaScript origins:**
  - Not required for the server-side authorization code flow implemented here (no browser OAuth popup/token exchange runs in frontend JS).
  - If you prefer to list them anyway:
    - `https://orthoclinic-ai-dashboard-aast.vercel.app`
    - `http://localhost:3000` *(local dev only)*

- **Authorized redirect URIs (exact match required):**
  - **Production (Vercel):**
    ```
    https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback
    ```
  - **Local development (Express/Vite):**
    ```
    http://localhost:3000/api/gmail/oauth/callback
    ```

## 4. Server-Side Environment Variables
Add these in your hosting environment (Vercel → Project Settings → Environment Variables, **never** prefixed with `VITE_`, and never committed to Git):

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GMAIL_OAUTH_CLIENT_ID` | Yes | OAuth 2.0 Web Application Client ID |
| `GMAIL_OAUTH_CLIENT_SECRET` | Yes | OAuth 2.0 Web Application Client Secret |
| `GMAIL_OAUTH_REFRESH_TOKEN` | Yes (after step 5) | Offline send-only refresh token |
| `GMAIL_OAUTH_REDIRECT_URI` | Recommended | Exact callback URI matching step 3 (otherwise derived from `APP_URL`) |
| `CLINIC_OWNER_EMAIL` | Yes | Recipient always alerted on explicit `Red_Flag_Status = YES` |
| `GMAIL_SENDER_EMAIL` | Optional | Explicit `From` address (defaults to `CLINIC_OWNER_EMAIL`) |

Existing variables (`GOOGLE_SERVICE_ACCOUNT_JSON`, `MAIN_SHEET_ID`, `CASES_SHEET_ID`, `CASES_TAB`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ORTHOCLINIC_RED_FLAG_WEBHOOK_URL`) remain unchanged.

## 5. One-Time Authorization to Obtain `GMAIL_OAUTH_REFRESH_TOKEN`
1. Deploy with `GMAIL_OAUTH_CLIENT_ID`, `GMAIL_OAUTH_CLIENT_SECRET`, `GMAIL_OAUTH_REDIRECT_URI`, and `CLINIC_OWNER_EMAIL` set (leaving `GMAIL_OAUTH_REFRESH_TOKEN` unset).
2. Request `GET /api/gmail/oauth/start` in your browser and open the returned `authUrl` (signed CSRF `state`, browser-bound `HttpOnly` nonce cookie, and PKCE `S256` challenge are enforced).
3. Sign in with the clinic owner's Gmail account and approve the `gmail.send` permission.
4. The callback page (`/api/gmail/oauth/callback`) displays the offline refresh token **once only** with `Cache-Control: no-store` and zero server logging.
5. Copy it into `GMAIL_OAUTH_REFRESH_TOKEN` in your server environment variables, close the tab, and redeploy.
6. Confirm `/api/health` returns `gmailOAuthConfigured: true`, `ownerEmailConfigured: true`, and `emailDeliveryConfigured: true`.

Once `GMAIL_OAUTH_REFRESH_TOKEN` is configured, `/api/gmail/oauth/start` and `/api/gmail/oauth/callback` lock themselves (`HTTP 403`) until you intentionally clear the token.

## 6. Email Delivery & Subscriber Rules
- **Clinic owner (`CLINIC_OWNER_EMAIL`):** Always notified on explicit `Red_Flag_Status = YES`, even if not in `Email_Subscriptions`.
- **Subscribers (`Email_Subscriptions`):** Only active (`Status = SUBSCRIBED`), explicitly verified (`Verified_At` / `Verified`), opted-in (`Critical_Red_Flag_Alerts = YES`) rows receive individual emails (deduped, owner excluded).
- **Resend / paid providers:** Not used or required.
- **Fallback:** If `GMAIL_OAUTH_*` is unset and `ORTHOCLINIC_EMAIL_WEBHOOK_URL` is set, the optional HTTPS email webhook is used.
- **Failure isolation:** Email errors never block saving a case or suppress the persistent `Red_Flag_Notifications` in-app alert.

## 7. Live Verification Checklist
Before marking live delivery complete:
1. Create one synthetic test case with `Red_Flag_Status = YES` on the deployed staging/preview environment.
2. Confirm the owner's Gmail inbox receives the alert email (no patient name or narrative included).
3. Confirm an eligible verified opted-in test subscriber receives a separate individual email.
4. Confirm unverified / unsubscribed entries receive nothing.
5. Confirm the alert appears in the in-app bell, survives full page refresh, and persists read/unread status.
