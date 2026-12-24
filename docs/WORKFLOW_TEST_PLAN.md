# Zapier Workflow Test Plan

## Published workflows to preserve
- SOAP Drafter
- Daily Clinic Digest
- Weekly Guideline Watch

## Safety rule
Make changes only in unpublished drafts. Do not edit, disable or publish over currently enabled workflows until a draft passes tests and the user explicitly approves publication.

## Test matrix
| Workflow | Test | Expected result |
|---|---|---|
| SOAP | Complete synthetic intake | SOAP and patient drafts; pending review; HOLD |
| SOAP | Missing optional fields | Missing-information markers; no invented findings |
| SOAP | Red-flag case | Clear flag/escalation; no autonomous treatment |
| SOAP | Duplicate trigger | No unintended duplicate authoritative report |
| SOAP | Write failure | Failure recorded; no false success |
| Daily digest | Canonical source has cases | Aggregates match dashboard source |
| Daily digest | No new cases | Honest zero-new-case digest |
| Daily digest | Rare case present | No identifying details in email |
| Weekly watch | Verified source change | Evidence-linked finding and source date |
| Weekly watch | Unverified lead | Marked unverified, not presented as guideline change |

## Run-log fields
Timestamp, workflow/version, run ID, case ID/report ID where applicable, status, safe error category and idempotency key. Avoid full narratives in logs.

## Email subscriptions
Do not activate unverified addresses. Verification tokens should be single-use and expire. Digests should contain aggregate counts only and no patient-identifiable details.
