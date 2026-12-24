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

test("server-only email and owner notification env vars never appear in frontend src/", () => {
  const srcFiles = walkFiles(path.resolve("src"));
  const forbidden = [
    "CLINIC_OWNER_EMAIL",
    "ORTHOCLINIC_EMAIL_WEBHOOK_URL",
    "RESEND_API_KEY",
    "NOTIFICATION_FROM_EMAIL",
  ];
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const secretName of forbidden) {
      assert.equal(
        content.includes(secretName),
        false,
        `${file} must not reference server-only env var ${secretName}`
      );
    }
  }
  const envExample = fs.readFileSync(path.resolve(".env.example"), "utf8");
  for (const secretName of forbidden) {
    assert.match(envExample, new RegExp(`^${secretName}=`, "m"));
  }
});

test("notification API routes exist and enforce rate limiting", () => {
  for (const rel of ["api/notifications.ts", "api/notifications/read.ts"]) {
    const src = fs.readFileSync(path.resolve(rel), "utf8");
    assert.match(src, /createRateLimiter/);
    assert.match(src, /extractClientIp/);
    assert.match(src, /status\(429\)/);
  }
  const serverSrc = fs.readFileSync(path.resolve("server.ts"), "utf8");
  assert.match(serverSrc, /app\.get\('\/api\/notifications'/);
  assert.match(serverSrc, /app\.post\('\/api\/notifications\/read'/);
  assert.match(serverSrc, /dispatchRedFlagNotification/);
});

test("frontend App.tsx fetches and persists notification read state via backend APIs", () => {
  const appSrc = fs.readFileSync(path.resolve("src/App.tsx"), "utf8");
  assert.match(appSrc, /fetchPersistentNotifications/);
  assert.match(appSrc, /markPersistentNotificationsRead/);
  assert.match(appSrc, /notif\.canOpenPatient !== false/);
});

test("Red_Flag_Notifications is kept out of MAIN_BATCH_RANGES and PROJECT_TABLE_KEYS", () => {
  const sheetsSrc = fs.readFileSync(path.resolve("server/sheets.ts"), "utf8");
  const mainRangesBlock = sheetsSrc.match(/const MAIN_BATCH_RANGES = \[[\s\S]*?\] as const;/);
  assert.ok(mainRangesBlock);
  assert.doesNotMatch(mainRangesBlock[0], /Red_Flag_Notifications/);
  const projectKeysBlock = sheetsSrc.match(/const PROJECT_TABLE_KEYS = \[[\s\S]*?\] as const;/);
  assert.ok(projectKeysBlock);
  assert.doesNotMatch(projectKeysBlock[0], /Red_Flag_Notifications/);
});
