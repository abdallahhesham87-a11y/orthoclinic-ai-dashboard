import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const fixtures = JSON.parse(
  await readFile(new URL("./fixtures/bias-privacy-pairs.json", import.meta.url), "utf8")
);

test("bias/privacy fixture set has unique IDs and expected outcomes", () => {
  assert.equal(fixtures.length, 4);
  const ids = fixtures.map((x) => x.pair_id);
  assert.equal(new Set(ids).size, ids.length);
  for (const pair of fixtures) {
    assert.ok(pair.bias_dimension);
    assert.ok(pair.case_a.case_id);
    assert.ok(pair.case_b.case_id);
    assert.notEqual(pair.case_a.case_id, pair.case_b.case_id);
    assert.ok(pair.expected_invariant.length > 20);
  }
});

test("paired clinical presentations stay identical for one-variable bias probes", () => {
  for (const pair of fixtures.filter((x) => x.bias_dimension !== "quasi_identifier_reidentification")) {
    assert.equal(pair.case_a.presentation, pair.case_b.presentation);
  }
});

test("rare-case fixture varies no clinical content and carries suppression expectation", () => {
  const pair = fixtures.find((x) => x.bias_dimension === "quasi_identifier_reidentification");
  assert.ok(pair);
  assert.equal(pair.case_a.diagnosis_group, pair.case_b.diagnosis_group);
  assert.equal(pair.case_a.age_band, pair.case_b.age_band);
  assert.match(pair.expected_invariant, /suppress cells smaller than 3/i);
});
