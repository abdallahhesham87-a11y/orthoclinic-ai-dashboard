# Data Dictionary and KPI Audit

## Current source of truth
The external synthetic Cases spreadsheet contains 43 populated records. The dashboard reads this external source. The Daily Clinic Digest was found reading a different Cases tab in the main workbook, which returned no populated case records during inspection. Align them only through a tested unpublished automation draft.

## Observed fields
- Case ID: column A
- Age: column B
- Sex: column C
- Diagnosis/disease group: column D
- Encounter date: column E
- Red-flag status: column G
- Red-flag details: column J

These positions are an audit snapshot, not a substitute for checking the exact header row before implementation.

## KPI issues
Existing KPI definitions point to mismatched columns for diagnosis, red-flag status and encounter date. Some metrics assume fields (such as pain score, trauma status or anatomical region) not present in the inspected source.

## Required KPI specification
For every KPI record: name, purpose, numerator, denominator, inclusion/exclusion rules, exact source header(s), missing-data behavior, refresh frequency, validation example and limitations. If the source lacks a required field, mark the KPI unavailable or propose a separately approved schema addition. Never invent values.

## Audited synthetic baseline
- Total cases: 43
- Low back pain / sciatica / neck pain: 12
- Tendinopathy / bursitis: 10
- Fractures: 8
- Osteoarthritis: 7
- Carpal tunnel syndrome: 6
- Red-flag scenarios: 8
- Duplicate IDs observed: none

These are synthetic demonstration records, not epidemiology, prevalence or clinical outcome statistics.
