# Data Dictionary and KPI Audit

## Canonical synthetic dataset snapshot
The external Cases workbook was audited with 43 populated synthetic records, 43 unique case IDs, and 8 records with red-flag scenarios. The main workbook's separate `Cases` tab was empty at the time of the audit. The dashboard uses the external workbook; the published Daily Clinic Digest reads the empty main-workbook tab. This source mismatch explains its zero-case emails.

## Audited column mapping
| Field | External Cases column | Availability |
|---|---:|---|
| Case ID | A | Present |
| Age | B | Present |
| Sex | C | Present |
| Diagnosis / disease group | D | Present |
| Encounter date | E | Present |
| Red-flag status | G | Present |
| Red-flag details | J | Present |
| Pain score | — | Not present in audited schema |
| Trauma flag | — | Not present as a separate audited field |
| Anatomical region | — | Not present as a separate audited field |

Column positions are an audit snapshot. Before changing formulas, confirm row-1 headers in the connected workbook. The Zapier Drive connector can find the external workbook and reports the connected account has writer access. However, the Sheets connector's Drive selector currently exposes only `My Google Drive`; its worksheet lookup for the shared workbook fails with `Requested entity was not found`. The likely integration fix is to add a shortcut to the shared workbook in the connected account's My Drive (or make a copy there), then retest the worksheet selector and dry-run. Do not claim a successful live refresh until this is resolved.

## Corrected KPI specification

| KPI | Definition / calculation | Source | Status |
|---|---|---|---|
| Total synthetic cases | Count non-empty unique Case IDs; report duplicates separately | A | Available |
| Most frequent disease group | Group by diagnosis/disease group; return highest count | D | Available |
| Least frequent disease group | Lowest non-zero group count | D | Available |
| Age-group distribution | Count documented ages in defined bands; report unknown separately | B | Available |
| Sex distribution | Count recorded values; do not infer missing values | C | Available |
| Monthly case trend | Parse encounter date, group by YYYY-MM; invalid/missing dates reported separately | E | Available |
| Red-flag scenario count | Count explicit positive status in G; use J only as supporting detail where status is blank/ambiguous; never infer "no" from blank | G, J | Available with manual QA |
| Trauma case count | Requires a separate structured trauma field | — | Unavailable |
| Mean pain score | Requires numeric pain score field | — | Unavailable |
| Anatomical-region distribution | Requires a structured anatomical-region field | — | Unavailable |

Do not calculate unavailable KPIs from free text or assume values. If the team adds fields, update the data dictionary, intake form, spreadsheet headers, validation rules and test cases together.

## Existing KPI_Definitions sheet defects
The current live definitions still reference:
- Disease group: column AA (should be D)
- Encounter date: column Q (should be E)
- Red-flag narrative: column L (status is G, details are J)
- Trauma field: column J (not a structured trauma field in the audited source)
- Pain score: column I (not present)
- Anatomical region: column F (not present)

The live KPI_Definitions worksheet has not been edited. The corrected mapping above is ready for entry, but updating the connected Google Sheet is a separate write operation and should be confirmed before applying it.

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
