# OrthoClinic AI — Workflow Diagram

## Current intended data flow

```mermaid
flowchart TD
  A[Patient intake form] --> B[Patient responses sheet]
  C[Doctor assessment form] --> D[Doctor responses sheet]
  B --> E[SOAP Drafter workflow]
  D --> E
  E --> F[AI-generated SOAP draft]
  F --> G[English and Arabic patient drafts]
  F --> H[Source-bound referral draft]
  F --> I[Automation run log]
  F --> J[SOAP Reports sheet]
  J --> K[Dashboard reports view]
  J --> L{Doctor review}
  L -->|Reviewed synthetic demo| M[Demo review recorded]
  L -->|Not reviewed| N[HOLD — no release]
  O[External synthetic Cases workbook] --> P[Dashboard KPIs]
  O --> Q[Daily Clinic Digest]
  R[Official guideline sources] --> S[Weekly Guideline Watch]
  S --> T[Guideline surveillance log]
  T --> Q
  Q --> U[Aggregate-only email]
```

## Important implementation notes
- The current published Daily Digest still points at the main workbook's empty Cases tab. The unpublished draft points at the external 43-case workbook but cannot yet resolve its worksheet in the Google Sheets connector. Add the shared workbook to My Drive via shortcut (or copy it there), then rerun the dry-run.
- The published SOAP Drafter remains unchanged. The unpublished review draft contains referral fields, a no-write dry-run, and a run-log step.
- The Weekly Guideline Watch review draft selects `standard/auto`; account-level cost/availability still requires verification.
- All patient-facing content remains on HOLD. The diagram describes the intended academic demonstration, not an authorization for production operation.
