# OrthoClinic AI — Implementation Plan

## Principles
Preserve the current React/Vite + TypeScript + API architecture and existing work. Work on branch `orthoclinic-improvements`; do not merge into `main`, deploy, or publish Zapier workflow replacements without explicit approval. Use synthetic data only and free-tier-compatible tools unless the user approves a cost.

## Workstreams
1. **Data contract/KPIs:** use the external 43-case spreadsheet as canonical source; map exact headers; reconcile every KPI; mark unsupported metrics unavailable; test dashboard refresh.
2. **Zapier reliability:** preserve published SOAP Drafter, Daily Clinic Digest and Weekly Guideline Watch; create unpublished drafts; align digest with canonical source; add SOAP execution logging, idempotency and failure handling; test success, missing data, duplicate and failure cases.
3. **Clinical outputs:** add referral reports; keep clinician-entered working diagnosis separate from AI differentials; include supporting/contradicting features, missing information, investigations, red flags, uncertainty and verified references; add versioning and retain HOLD.
4. **Subscriptions:** pending/verified/active/unsubscribed states, expiring single-use verification, daily/weekly preference, duplicate prevention and unsubscribe; aggregate-only digest content; free-tier review.
5. **KEC 13:** paired synthetic bias tests, rare-case quasi-identifier tests, suppression/generalization, minimum-necessary data, AI disclosure, medication/allergy checks, audit events, incident log and patient readability/translation checks.
6. **Phase 1:** preserve disease library, templates, prompts, evidence register and 96/100 score; resolve unsupported claims; recheck source links/dates; add reproducible tests without inventing historical raw outputs or scores.
7. **Dashboard/submission:** improve UI after data definitions; add PDF access; prepare KPI definitions, workflow diagram/run log, report examples, privacy/bias evidence, tool justification, safety statement and TA demonstration.

## Validation gates
Build and lint/typecheck pass; no secrets committed; synthetic data only; KPI calculations match source; dashboard/digest use same source; workflow tests recorded without replacing live workflows; reports remain on HOLD; all claims are backed by tests or evidence.


## Execution status — 24 December 2026

### Implemented on the feature branch
- Consultation output now has explicit fields for contradicting/not-documented features and medication/allergy safety checks.
- Aggregate AI snapshot suppresses small groups and excludes case-level identifiers, dates and red-flag narratives.
- Reports UI includes referral draft display/print sections; server fetch range extended to columns A:V.
- SOAP draft now includes a dry-run path, source-bound referral draft fields, and an Automation_Run_Log success entry.
- Daily Digest draft now targets the audited external 43-case workbook and correct source columns (diagnosis D, encounter date E, red-flag status G, details J); emails contain aggregate counts rather than case-level details. A dry-run path was added.
- SOAP and Weekly Guideline Watch drafts changed from `premium/auto` to `standard/auto`; this selects the standard tier but account-level cost/availability must still be verified before publishing.
- Added CI workflow for TypeScript type-check and Vite build; the first CI attempt failed at Node setup because npm cache was configured without a lockfile. Cache configuration was removed; a subsequent run has not yet been observed.
- Added submission docs for referral schema, subscriptions, bias/privacy incidents, demo runbook and tool justification.

### Tested
- SOAP dry-run test passed for synthetic case ORTHO-003. It found the matching synthetic patient intake and returned referral/red-flag field presence. The dry-run did not call AI, send email or write to Sheets.
- Daily Digest dry-run failed at the initial Google Sheets read with `Requested entity was not found`. Google Drive can find the external workbook under the connected account, but the Google Sheets action cannot read it. Do not publish the draft until this connector/permission issue is resolved and the dry-run passes.

### Still blocked / not complete
- Add `Referral_Status`, `Referral_Draft`, and `Referral_QA` headers in row 1 of `SOAP_Reports` columns T:V before publishing the SOAP draft.
- Resolve Google Sheets connector access to the external 43-case workbook.
- Verify `standard/auto` model entitlement/cost in the user's Zapier account; do not assume the label guarantees zero cost.
- Add a verified subscription lifecycle and secure sign-up/unsubscribe endpoint. The current document is a design contract, not a live subscription feature.
- Add authenticated server-side RBAC before any real clinician sign-off; the current sign-off remains synthetic demo-only.
- Complete a full build/typecheck and end-to-end run, and validate KPI formulas against live header names.
- Verify Phase 1 evidence source links and clinical localization with qualified reviewers; preserve historical score and do not invent raw outputs.

No published workflow has been changed. No draft has been published. No merge or deployment has occurred.


### Latest validation update
- GitHub Actions run #26 completed the TypeScript check, synthetic bias/privacy fixture tests, and Vite production build successfully.
- The first fixture test run correctly caught that the measurement-bias pair varied two fields; the fixture was corrected so only the pain-score field differs. The subsequent run passed.
- SOAP draft dry-run now returns a preview of the source-bound referral draft for ORTHO-003 without invoking AI or writing/sending anything.
- Daily Digest remains blocked because the external workbook is shared with the connected account but is not resolving through the Google Sheets connector's worksheet lookup. The connector's Drive selector exposes only My Google Drive. Add a shortcut to the shared workbook in My Drive (or make a copy there), then rerun the digest dry-run.
- The corrected KPI definitions remain in documentation only; the live KPI_Definitions worksheet has not been changed.
