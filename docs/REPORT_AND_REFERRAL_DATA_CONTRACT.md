# SOAP, Referral and Run-Log Data Contract

## Current SOAP_Reports fields
Columns A:S are the existing report contract. The workflow must continue to mark every report AI-generated and pending doctor review. Patient-facing English and Arabic drafts remain on HOLD.

## Referral extension — required headers
Before publishing the SOAP Drafter draft, add these exact headers to row 1 of the `SOAP_Reports` worksheet:

| Column | Header | Meaning |
|---|---|---|
| T | Referral_Status | NOT REQUESTED or AI-GENERATED DRAFT — PENDING DOCTOR REVIEW |
| U | Referral_Draft | Source-bound referral text, generated only when the doctor entered a referral/escalation plan |
| V | Referral_QA | Reminder that source fields, recipient and clinical content require clinician verification |

The unpublished workflow writes these values to columns T:V. The dashboard reads and displays them. Do not publish until the headers are present and a synthetic dry-run confirms the sheet mapping.

## Referral content rules
- The referral is not generated as a new clinical recommendation.
- It is assembled only from clinician-entered referral reason, working diagnosis, examination, investigations and escalation fields.
- Missing values are explicitly labelled not documented.
- It contains no invented recipient, specialty, urgency or treatment.
- It is marked as an AI-generated draft and is never sent by the workflow.
- A clinician must verify patient identity, recipient, contents and signature.

## Automation_Run_Log
The SOAP workflow appends a run record to the existing log tab. It stores workflow, synthetic case ID, timestamp, status, report ID, version and a minimal note. It must not store patient narratives, names, medications or full AI outputs.

## Idempotency and versioning
The report ID remains linked to the originating doctor-assessment row. Durable step journaling prevents duplicate execution of completed steps during retries. A new source row creates a new report record; reviewers must select the authoritative report by ID and timestamp. Do not overwrite an older reviewed report.
