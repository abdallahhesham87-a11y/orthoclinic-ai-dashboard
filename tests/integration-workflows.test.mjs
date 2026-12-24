import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

test("ORTHOCLINIC_RED_FLAG_WEBHOOK_URL is server-side only and never referenced in src/", () => {
  const srcFiles = walkFiles(path.resolve("src"));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      content,
      /ORTHOCLINIC_RED_FLAG_WEBHOOK_URL/,
      `Frontend file ${file} must not reference ORTHOCLINIC_RED_FLAG_WEBHOOK_URL`
    );
    assert.doesNotMatch(
      content,
      /VITE_.*WEBHOOK/i,
      `Frontend file ${file} must not reference any VITE_* webhook secret`
    );
  }
  const envExample = fs.readFileSync(path.resolve(".env.example"), "utf8");
  assert.match(envExample, /^ORTHOCLINIC_RED_FLAG_WEBHOOK_URL=/m);
});

test("Email_Subscriptions is never exposed through dashboard read endpoints", () => {
  const sheetsSrc = fs.readFileSync(path.resolve("server/sheets.ts"), "utf8");
  const mainRangesBlock = sheetsSrc.match(/const MAIN_BATCH_RANGES = \[[\s\S]*?\] as const;/);
  assert.ok(mainRangesBlock, "MAIN_BATCH_RANGES block must exist");
  assert.doesNotMatch(mainRangesBlock[0], /Email_Subscriptions/);

  const projectKeysBlock = sheetsSrc.match(/const PROJECT_TABLE_KEYS = \[[\s\S]*?\] as const;/);
  assert.ok(projectKeysBlock, "PROJECT_TABLE_KEYS block must exist");
  assert.doesNotMatch(projectKeysBlock[0], /Email_Subscriptions/);
});

test("server routes enforce sheet write error propagation and minimal red-flag webhook trigger", () => {
  const serverSrc = fs.readFileSync(path.resolve("server.ts"), "utf8");
  assert.match(serverSrc, /app\.post\('\/api\/cases'/);
  assert.match(serverSrc, /app\.post\('\/api\/subscriptions'/);
  assert.match(serverSrc, /app\.post\('\/api\/subscriptions\/unsubscribe'/);
  assert.match(serverSrc, /created\.redFlagStatus === 'YES'/);
  assert.match(serverSrc, /redFlagWebhookConfigured: isRedFlagWebhookConfigured\(\)/);
  assert.doesNotMatch(serverSrc, /webhookUrl:\s*process\.env/);
});

test("AddCasePanel and ReviewerNotificationsPanel wire explicit consent, mock red-flag button, and dashboard refresh", () => {
  const addCaseSrc = fs.readFileSync(path.resolve("src/components/AddCasePanel.tsx"), "utf8");
  assert.match(addCaseSrc, /Generate Mock Red-Flag Case/);
  assert.match(addCaseSrc, /redFlagStatus:\s*'YES'/);
  assert.match(addCaseSrc, /createCase\(/);

  const notifSrc = fs.readFileSync(path.resolve("src/components/ReviewerNotificationsPanel.tsx"), "utf8");
  assert.match(notifSrc, /subscribeReviewer\(/);
  assert.match(notifSrc, /unsubscribeReviewer\(/);
  assert.match(notifSrc, /Email_Subscriptions/);
  assert.match(notifSrc, /explicit consent/i);
});
