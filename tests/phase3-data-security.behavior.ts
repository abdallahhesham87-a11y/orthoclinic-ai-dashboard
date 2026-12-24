import test from "node:test";
import assert from "node:assert/strict";
import { buildDiagnosisGroups } from "../src/utils/chartLabels.ts";
import { csvCell } from "../src/utils/export.ts";
import { buildSubscriptionRowValues } from "../server/sheets.ts";
import { createRateLimiter, extractClientIp } from "../server/rateLimit.ts";

test("buildDiagnosisGroups keeps distinct diagnoses with identical 19-char prefixes separate", () => {
  const rows = [
    { Diagnosis: "Anterior cruciate ligament tear", Red_Flag_Status: "Yes" },
    { Diagnosis: "Anterior cruciate ligament tear", Red_Flag_Status: "No" },
    { Diagnosis: "Anterior cruciate ligament sprain", Red_Flag_Status: "No" },
    { Diagnosis: "Knee osteoarthritis", Red_Flag_Status: "No" },
  ];

  const groups = buildDiagnosisGroups(
    rows,
    (r) => r.Diagnosis,
    (r) => r.Red_Flag_Status === "Yes",
    20
  );

  assert.equal(groups.length, 3);

  const tear = groups.find((g) => g.fullName === "Anterior cruciate ligament tear");
  const sprain = groups.find((g) => g.fullName === "Anterior cruciate ligament sprain");
  const oa = groups.find((g) => g.fullName === "Knee osteoarthritis");

  assert.ok(tear);
  assert.ok(sprain);
  assert.ok(oa);
  assert.equal(tear.cases, 2);
  assert.equal(tear.redFlags, 1);
  assert.equal(sprain.cases, 1);
  assert.equal(sprain.redFlags, 0);
  // Colliding truncated prefixes must keep full diagnosis labels so chart bars are distinguishable
  assert.equal(tear.label, "Anterior cruciate ligament tear");
  assert.equal(sprain.label, "Anterior cruciate ligament sprain");
  assert.notEqual(tear.label, sprain.label);
  // Non-colliding short label stays clean
  assert.equal(oa.label, "Knee osteoarthritis");
});

test("buildDiagnosisGroups handles blank diagnoses as Unspecified", () => {
  const groups = buildDiagnosisGroups(
    [{ Diagnosis: "   " }, { Diagnosis: "" }],
    (r) => r.Diagnosis,
    () => false,
    20
  );
  assert.equal(groups.length, 1);
  assert.equal(groups[0].fullName, "Unspecified");
  assert.equal(groups[0].cases, 2);
});

test("csvCell neutralizes formula injection prefixes including leading whitespace, tabs, and CR", () => {
  assert.equal(csvCell("=SUM(A1:A2)"), "\"'=SUM(A1:A2)\"");
  assert.equal(csvCell("+1+1"), "\"'+1+1\"");
  assert.equal(csvCell("-2+3"), "\"'-2+3\"");
  assert.equal(csvCell("@SUM(1,2)"), "\"'@SUM(1,2)\"");
  assert.equal(csvCell("\t=1+1"), "\"'\t=1+1\"");
  assert.equal(csvCell("\r=1+1"), "\"' =1+1\"");
  assert.equal(csvCell(" =SUM(A1)"), "\"' =SUM(A1)\"");
  assert.equal(csvCell("\n=cmd"), "\"' =cmd\"");
  assert.equal(csvCell("=HYPERLINK(\"https://example.com\")"), "\"'=HYPERLINK(\"\"https://example.com\"\")\"");
});

test("csvCell quotes RFC-4180 delimiters and leaves safe text untouched", () => {
  assert.equal(csvCell("Knee pain"), "Knee pain");
  assert.equal(csvCell("Pain, swelling"), "\"Pain, swelling\"");
  assert.equal(csvCell("A; B"), "\"A; B\"");
  assert.equal(csvCell("He said \"ok\""), "\"He said \"\"ok\"\"\"");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(42), "42");
});

test("buildSubscriptionRowValues preserves 7-column layout and extra columns beyond G", () => {
  const sevenHeaders = [
    "Subscription_ID",
    "Email",
    "Consent",
    "Status",
    "Subscribed_At",
    "Unsubscribed_At",
    "Updated_At",
  ];
  const row7 = buildSubscriptionRowValues(sevenHeaders, {
    subscriptionId: "SUB-001",
    email: "demo@example.com",
    status: "SUBSCRIBED",
    consented: true,
    subscribedAt: "2026-01-01T00:00:00Z",
    unsubscribedAt: "",
    updatedAt: "2026-01-01T00:00:00Z",
  });
  assert.equal(row7.length, 7);
  assert.deepEqual(row7, [
    "SUB-001",
    "demo@example.com",
    "YES",
    "SUBSCRIBED",
    "2026-01-01T00:00:00Z",
    "",
    "2026-01-01T00:00:00Z",
  ]);

  const extendedHeaders = [...sevenHeaders, "Notes", "Source_Channel", "Cohort"];
  const row10 = buildSubscriptionRowValues(extendedHeaders, {
    subscriptionId: "SUB-001",
    email: "demo@example.com",
    status: "UNSUBSCRIBED",
    consented: false,
    subscribedAt: "2026-01-01T00:00:00Z",
    unsubscribedAt: "2026-01-05T00:00:00Z",
    updatedAt: "2026-01-05T00:00:00Z",
    existingRow: [
      "SUB-001",
      "demo@example.com",
      "YES",
      "SUBSCRIBED",
      "2026-01-01T00:00:00Z",
      "",
      "2026-01-01T00:00:00Z",
      "Keep this note",
      "AAST-Demo",
      "Faculty",
    ],
  });
  assert.equal(row10.length, 10);
  assert.equal(row10[3], "UNSUBSCRIBED");
  assert.equal(row10[4], "2026-01-01T00:00:00Z");
  assert.equal(row10[5], "2026-01-05T00:00:00Z");
  assert.equal(row10[7], "Keep this note");
  assert.equal(row10[8], "AAST-Demo");
  assert.equal(row10[9], "Faculty");
});

test("createRateLimiter enforces sliding-window limits and resets after windowMs", () => {
  const check = createRateLimiter({ limit: 2, windowMs: 10_000 });

  const r1 = check("ip-1", 1000);
  assert.equal(r1.limited, false);
  assert.equal(r1.remaining, 1);

  const r2 = check("ip-1", 2000);
  assert.equal(r2.limited, false);
  assert.equal(r2.remaining, 0);

  const r3 = check("ip-1", 3000);
  assert.equal(r3.limited, true);
  assert.equal(r3.remaining, 0);
  assert.ok(r3.retryAfterSec >= 1);

  // Separate client key is unaffected
  const other = check("ip-2", 3000);
  assert.equal(other.limited, false);
  assert.equal(other.remaining, 1);

  // After oldest timestamp ages past windowMs, requests are permitted again
  const r4 = check("ip-1", 11_001);
  assert.equal(r4.limited, false);
});

test("extractClientIp prefers first x-forwarded-for address, then x-real-ip, then unknown", () => {
  assert.equal(extractClientIp({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" }), "203.0.113.10");
  assert.equal(extractClientIp({ "x-forwarded-for": ["198.51.100.5, 10.0.0.2"] }), "198.51.100.5");
  assert.equal(extractClientIp({ "x-real-ip": "192.0.2.7" }), "192.0.2.7");
  assert.equal(extractClientIp({}), "unknown");
  assert.equal(extractClientIp(undefined), "unknown");
});
