# OrthoClinic AI | Clinical Command Center

Shareable academic prototype dashboard backed by server-side Google Sheets access (no viewer login required) and server-side Gemini aggregate data consultation.

> **Important:** All case records displayed in this dashboard are synthetic demonstration data. Patient-facing English and Arabic drafts remain permanently on **HOLD**, and demo sign-off is restricted server-side to synthetic cases `ORTHO-003` and `ORTHO-004`.

## Architecture & Zapier Separation

- **Google Forms → Zapier → Google Sheets:** Form submissions and Zapier automations remain completely untouched outside this application. Submitting the Patient Intake or Doctor Assessment Google Form updates the connected sheets via Zapier; click **Refresh data** in the dashboard to pull updates.
- **No viewer sign-in:** The Express server authenticates directly with Google Sheets using a service account configured in Secrets.
- **Private tab exclusion:** `Patient_Responses` is never read or exposed by the server or client.

## Setup Instructions

1. **Create a Google Cloud service account** in your Google Cloud project and enable the **Google Sheets API**.
2. **Generate a JSON key** for that service account.
3. **Add `GOOGLE_SERVICE_ACCOUNT_JSON` in AI Studio Secrets** containing the full JSON key contents.
4. **Share both spreadsheets with the service account's `client_email`:**
   - Main workbook (`1foIbQyVBORORsn8s1lMZ59WKBVyC4ZRq2ImhgeTkI6U` — `OrthoClinic_AI_Database`): **Editor** (needed for `ORTHO-003` / `ORTHO-004` demo sign-off writes to `SOAP_Reports`).
   - Cases workbook (`1paOluiFo3a2cc3TaWzu1CMLML5_-jq1KWtvXmv3QRJE` — `AI Orthopedic Clinic – Patient Database`): **Viewer** or **Editor**.
5. **Add `GEMINI_API_KEY` in AI Studio Secrets** to enable the aggregate AI data consultation panel (uses aggregate counts only, built server-side).
6. **Verify `CASES_TAB`** defaults to `orthopedic_clinic_43_redflags` (or override via Secrets if renamed) and check `/api/health` to confirm `serviceAccountConfigured`, `sheetsReachable`, and `geminiConfigured`.

## Backend Endpoints

- `GET /api/health` — reports configuration and Sheets reachability status.
- `GET /api/meta` — returns live worksheet GIDs (excluding `Patient_Responses`).
- `GET /api/data` (`?refresh=1` to bypass 30s cache) — returns parsed synthetic cases, doctor responses, filtered SOAP reports, KPIs, and 8 project registers.
- `POST /api/consult` — server-side Gemini consultation using a server-built aggregate snapshot (rate-limited).
- `POST /api/signoff` — mutex-serialized demo review write-back restricted strictly to `ORTHO-003` and `ORTHO-004`.
