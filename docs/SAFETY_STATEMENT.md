# OrthoClinic AI — One-Page Safety and Privacy Statement

**Purpose.** OrthoClinic AI is an academic demonstration of AI-assisted orthopaedic clinic documentation and operations. It is not a medical device, validated diagnostic system, autonomous triage service, prescribing system or production electronic health record.

**Data.** The project uses synthetic demonstration cases only. No real patient data should be entered. The dashboard excludes the private `Patient_Responses` tab from its server read path, but this does not replace spreadsheet-level access controls. Rare-case combinations can re-identify a synthetic record; aggregate groups smaller than three are suppressed and case-level identifiers, dates and red-flag narratives are excluded from aggregate AI context and digest email.

**AI boundaries.** AI-generated consultation, SOAP, referral and patient-language text is advisory and must be labelled as AI-generated. The model must separate supplied facts, missing information, inference and verified evidence; show supporting and contradicting/not-documented features; disclose uncertainty; and never invent clinical findings, diagnoses, investigations, medication or dosage. Medication/allergy information requires clinician reconciliation. No AI-generated output is automatically adopted.

**Human oversight.** A named clinician must review and edit every clinical report, referral and patient-facing translation. The current sign-off flow is a synthetic academic demonstration restricted to selected demo cases. It is not authenticated professional identity or permission for real patient release. Patient-facing drafts remain on HOLD.

**Bias and fairness.** Paired synthetic tests vary representation, measurement and proxy attributes while holding clinical facts constant. Outputs are reviewed for unjustified changes in differential, urgency, investigations or access to care. This is a test plan and fixture set, not proof of fairness or clinical performance.

**Security and privacy.** The current role selector is client-side demo state. The inspected API handlers do not establish authenticated server-side RBAC. Rate limits and in-process locks are not production-grade distributed controls. The prototype must not be used with real patient data until authenticated identity, server-side authorization, secure secrets, audit controls, access restrictions, incident response and a privacy/security review are implemented.

**Legal and governance.** Egyptian Personal Data Protection Law 151/2020, institutional policies and relevant GAHAR/JCI controls are governance considerations. This statement is not legal advice or a certification of compliance.

**Incident response.** Unsupported clinical claims, missed red flags, bias, privacy disclosure, translation mismatch, mislinked reports, duplicate sign-off or accidental release must be recorded, contained, investigated, corrected and retested.

**Release rule.** No live workflow replacement, deployment, patient communication or real clinical release is authorized by this academic branch. Synthetic-only use and clinician review remain mandatory.
