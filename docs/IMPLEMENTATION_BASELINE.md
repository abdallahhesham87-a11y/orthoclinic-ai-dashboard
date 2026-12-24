# OrthoClinic AI — Implementation Baseline

Audit date: 24 December 2026
Repository: abdallahhesham87-a11y/orthoclinic-ai-dashboard
Baseline branch: main
Working branch: orthoclinic-improvements

## Scope and safeguards
This is a read-only baseline before implementation. The project remains an educational demonstration using synthetic cases only. No production-clinical, legal-compliance, or security certification is claimed.

## Existing architecture
- React + Vite + TypeScript frontend.
- Express/API backend and Vercel function endpoints.
- Google Sheets integration.
- Gemini-powered clinical consultation.
- Zapier automations for SOAP drafting, Daily Clinic Digest, and Weekly Guideline Watch.

## Existing functionality to preserve
- Dashboard and charts, bilingual UI, dark/light theme.
- Phase 1 evidence/knowledge library, disease-specific intake templates, prompt library and traceability views.
- Gemini clinical consultation with differential suggestions, supporting features, missing information, red flags and investigations.
- SOAP generation and English/Arabic patient drafts.
- Existing published Zapier workflows and source Google Forms/Sheets.

## Verified data baseline
The external Cases worksheet currently contains 43 populated synthetic cases, with unique case IDs and five diagnosis groups:
- Low back pain / sciatica / neck pain: 12
- Tendinopathy / bursitis: 10
- Fractures: 8
- Osteoarthritis: 7
- Carpal tunnel syndrome: 6

Eight cases are marked as red-flag scenarios in the inspected dataset. The actual source count is 43, not the 50-record target mentioned in a separate template. Do not report 50 as the live count.

## Phase 1 baseline
The existing Phase 1 materials report five disease groups, five structured intake templates, 20 prompts, 30 evidence-register entries and a 96/100 user-reviewed synthetic prompt score. This is not independent clinical validation. Documented gaps include missing prompt-level raw test evidence/model version, unassigned individual scores for four 4/5 work-up prompts, local pathway gaps, and a CTS-6 numerical threshold attribution that the evidence register itself says was not verified. Preserve the existing work and score; do not invent missing test results.

## Dashboard/data findings
The existing KPI definitions do not consistently match the live external Cases schema. In particular, definitions reference columns that do not correspond to the current source positions for diagnosis, red-flag status and encounter date. Some definitions require fields not present in the inspected source. Reconcile KPI definitions against the actual header row and source columns before presenting them as live metrics.

## Automation findings
Three published workflows are enabled: SOAP Drafter, Daily Clinic Digest, and Weekly Guideline Watch.

The Daily Clinic Digest currently reads a Cases worksheet in the main workbook, whereas the dashboard reads the external Cases spreadsheet containing the 43 synthetic cases. The main workbook Cases tab returned no populated cases in the inspection. Align the digest with the canonical case source, subject to a test/draft workflow.

The published SOAP workflow writes reports but does not append every execution to the spreadsheet Automation_Run_Log. Add a logging step in an unpublished draft and test before considering publication.

The existing workflows use a hardcoded digest recipient; verified doctor email subscriptions are not implemented. Preserve published workflows until replacement drafts are tested and explicitly approved for publication.

## Reports and sign-off
The report sheet contained seven report records at inspection: two marked DEMO REVIEWED — SYNTHETIC ONLY and five pending review. Both reviewed records retain HOLD — DEMONSTRATION ONLY; NOT FOR PATIENT RELEASE.

The API sign-off handler accepts caller-supplied reviewer information and is not an authenticated clinician identity mechanism. Retain demo-only HOLD behavior. Do not describe this as a production signature. Multiple report records exist for some cases; add explicit report version/current-record handling.

SOAP and bilingual patient draft generation exist. A separate complete referral document generator was not verified.

## Security observations
- Frontend role selection/permissions are not a server-side authorization boundary.
- The inspected data and sign-off API handlers show no evident authentication middleware.
- Consultation rate limiting is in-memory and is not a reliable global serverless rate limiter.
- Patient_Responses is excluded from dashboard data paths inspected, but this does not prove spreadsheet-level access isolation.
- Gemini receives consultation inputs; synthetic-only data and provider data-handling review remain required.

These are code-inspection findings, not results of a penetration test or deployment audit. Deployment-level protections, Google Sheet permissions and runtime behavior were not independently verified.

## KEC 13 alignment priorities
Implement paired synthetic bias tests, quasi-identifier re-identification tests, privacy-by-design, visible AI disclosure, evidence grounding, medication/allergy checks, timestamped audit events, incident/near-miss reporting, human review/override and plain-language patient communication.

## Constraints
Synthetic data only. No paid services without prior approval. No automatic clinical orders, prescriptions, diagnoses or patient release. No publishing or deployment without explicit approval. Do not claim legal compliance, clinical validation or production-grade security without independent review.
