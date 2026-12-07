import assert from "node:assert/strict";
import test from "node:test";
import cases from "../data/cases.json" with { type: "json" };
import lean from "../data/lean.json" with { type: "json" };
import { issueLabel, justicesNamedInCases, leanShapeErrors } from "./lean.mjs";

test("lean.json includes every justice from the opinions, with scores inside their intervals", () => {
  const errors = leanShapeErrors(lean, cases);
  assert.deepEqual(errors, []);
  const named = justicesNamedInCases(cases);
  assert.ok(named.size >= 9);
  for (const name of named) {
    assert.ok(lean.justices.some((justice) => justice.lastName === name));
  }
});

test("issue keys become readable labels", () => {
  const keys = new Set();
  for (const justice of lean.justices) {
    for (const key of Object.keys(justice.issues ?? {})) keys.add(key);
  }
  assert.ok(keys.size > 0);
  for (const key of keys) {
    const label = issueLabel(key);
    assert.equal(label.includes("_"), false, key);
    assert.notEqual(label, key);
  }
  assert.equal(issueLabel("agency_power"), "Agency power");
});
