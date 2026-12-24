# OrthoClinic AI | Clinical Command Center

Shareable academic prototype dashboard backed by server-side Google Sheets access (no viewer login required) and server-side Gemini aggregate data consultation.

> **Important:** All case records displayed in this dashboard are synthetic demonstration data. Patient-facing English and Arabic drafts and referral drafts remain on **HOLD**. Demo sign-off is restricted server-side to synthetic cases `ORTHO-003` and `ORTHO-004`; this is not authenticated physician sign-off.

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

## Aggregate Privacy & Unavailable Metrics

- **Small-group suppression (`< 3`):** Aggregate charts, summaries, and the server-side AI snapshot suppress groups with fewer than 3 cases (combining them into `Suppressed (<3)` or suppressing binary chart splits when any non-zero slice is below 3).
- **No free-text metric derivation:** `Anatomical_Region` is no longer inferred from unstructured `Main Complaint` text. In the audited external cases schema, **Anatomical Region**, **Pain Score**, and **Trauma Flag** are unavailable and labeled as such until structured columns are added to the source spreadsheet.

## Safety and project documentation

- [Implementation baseline](docs/IMPLEMENTATION_BASELINE.md)
- [Implementation plan and validation gates](docs/IMPLEMENTATION_PLAN.md)
- [Data dictionary and KPI audit](docs/DATA_DICTIONARY_AND_KPI_AUDIT.md)
- [KEC 13 safety and privacy plan](docs/KEC13_SAFETY_AND_PRIVACY_PLAN.md)
- [One-page safety statement](docs/SAFETY_STATEMENT.md)
- [Workflow diagram](docs/WORKFLOW_DIAGRAM.md)
- [Bias, rare-case privacy and incident tests](docs/BIAS_PRIVACY_INCIDENT_TESTS.md)
- [SOAP and referral data contract](docs/REPORT_AND_REFERRAL_DATA_CONTRACT.md)
- [Digest subscription design](docs/SUBSCRIPTION_AND_DIGEST_DESIGN.md)
- [Workflow test plan](docs/WORKFLOW_TEST_PLAN.md)
- [TA demo runbook and tool justification](docs/DEMO_RUNBOOK_AND_TOOL_JUSTIFICATION.md)

The referral draft extension uses columns `T:V` of `SOAP_Reports` (`Referral_Status`, `Referral_Draft`, and `Referral_QA`). The referral is source-bound, is not sent, and requires clinician review.

## Security boundary

The current role selector is client-side demo state. The inspected API handlers do not establish authenticated server-side RBAC. Do not use this prototype with real patient information or claim production security, clinical validation, or legal compliance. Add authenticated identity, server-side authorization, audit protections, and deployment-level access controls before any real clinical use.
