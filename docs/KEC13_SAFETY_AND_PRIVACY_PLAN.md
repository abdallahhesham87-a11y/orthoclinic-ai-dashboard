# KEC 13 — Safety, Privacy, Bias and Human Oversight

## Intended use
Educational demonstration using synthetic cases only. This is not a validated medical device, EHR, autonomous diagnostic system or prescribing system.

## Controls
1. **Bias/equity:** paired synthetic tests for representation, measurement and proxy/label bias. Compare differential suggestions, urgency, investigations and patient explanations while varying one non-clinical attribute at a time.
2. **Privacy:** minimum necessary data; no real patient data; review direct and indirect identifiers.
3. **Rare-case re-identification:** test combinations of age, dates, location, occupation, diagnosis and history; suppress/generalize small groups and avoid detailed rare-case drill-downs.
4. **Transparency:** label AI-generated content, uncertainty, missing information and evidence; identify model/provider where known.
5. **Clinical safety:** no autonomous diagnosis, prescription, test order or patient report release. Reconcile medication/allergy information when medication data are processed.
6. **Accountability:** timestamp draft creation, clinician review, edits, overrides and state transitions.
7. **Human oversight:** clinician-entered working diagnosis stays separate from AI suggestions. Demo sign-off is not authenticated professional authorization; all reports remain on HOLD.
8. **Patient communication:** plain-language material and Arabic/English meaning-consistency checks.

## Bedside five-question check
- Privacy: have direct and indirect identifiers been removed?
- Grounding: are clinical claims supported by verified sources?
- Equity: has the output been tested across relevant groups?
- Bedside: is it consistent with examination, vitals and investigations?
- Sign-off: is review/override documented by an authorized clinician in a real clinical setting?

## Incident/near-miss categories
Unsupported claim; missed or incorrectly escalated red flag; biased output; privacy disclosure/re-identification; incorrect translation; duplicate or mislinked report; mistaken sign-off/release.

## Legal caution
Egyptian Personal Data Protection Law 151/2020 is a relevant governance consideration. This prototype document is not a legal opinion or certification of compliance.
