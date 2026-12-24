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


## Execution record — 24 December 2026
| Test | Result | Evidence / limitation |
|---|---|---|
| SOAP draft dry-run, ORTHO-003 | PASS | Matching synthetic patient intake found; referral preview produced from doctor-entered referral reason; no AI call, email or Sheets write |
| Daily Digest draft dry-run | BLOCKED | Google Sheets connector cannot resolve worksheet in shared external workbook; read failed with "Requested entity was not found" |
| TypeScript check | PASS | GitHub Actions CI run #26 |
| Synthetic bias/privacy fixture structure | PASS | GitHub Actions CI run #26 |
| Vite production build | PASS | GitHub Actions CI run #26 |
| Full SOAP AI generation | NOT RUN | Would call AI and write to the connected Sheets account; standard-tier entitlement and write-side effects need separate validation |
| Daily Digest email delivery | NOT RUN | No email test; external workbook read is blocked |
| Weekly Guideline Watch | NOT RUN | Standard-tier cost/availability not verified; workflow writes a log row |
| Published workflow replacements | NOT PERMITTED | All published workflows remain unchanged |

A green CI run validates TypeScript, fixture structure and frontend build only. It does not prove clinical correctness, external connector access, email delivery, Zapier runtime behavior, authentication or production security.
