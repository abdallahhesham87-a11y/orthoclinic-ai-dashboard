# TA Demonstration Runbook and Tool Justification

## Demonstration sequence
1. Open the dashboard and state that all records are synthetic.
2. Add a synthetic patient intake and matching doctor assessment using the existing forms.
3. Refresh the dashboard and show the case count and disease-group distribution update.
4. Show the AI consultation panel as AI-generated decision support, including supporting features, contradicting/not-documented features, missing information, red flags and medication/allergy checks.
5. Show the SOAP and referral drafts; point out the pending doctor review state and patient-release HOLD.
6. Show the Automation_Run_Log and the daily/weekly workflow run history.
7. Show a reviewed synthetic demo report, emphasizing that the demo review is not an authenticated clinical signature and never releases a patient report.

## Tool justification
| Tool | Role | Justification / boundary |
|---|---|---|
| Google Forms | Structured patient and doctor intake | Familiar, low-cost input for synthetic demonstration |
| Google Sheets | Structured records, KPI source and run log | Auditable tabular source; permissions must be restricted |
| React + Vite + TypeScript | Dashboard and report interface | Existing project architecture; no rebuild required |
| Express/API functions | Server-side data and AI boundary | Keeps provider keys out of browser; handlers still need production authentication |
| Gemini | Structured aggregate consultation | Outputs are advisory, labelled AI-generated and require review |
| Zapier | SOAP draft, digest and guideline watch | Demonstrates event/schedule automation; drafts remain unpublished until tested |
| GitHub | Version control and review | Feature branch and draft PR isolate changes from main |

## Demonstration limitations
The external 43-case workbook is visible in Drive to the connected account, but the Google Sheets Zapier action currently returns "Requested entity was not found" when reading it. Do not demonstrate a successful digest against that source until the Sheets connection can read it. The current dashboard/service-account path and Zapier connector are separate integrations and must each be tested.

No production deployment, real patient use, clinical validation, legal compliance certification or authenticated physician sign-off is claimed.
