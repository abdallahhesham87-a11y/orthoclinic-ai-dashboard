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
