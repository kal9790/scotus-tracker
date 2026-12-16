import assert from "node:assert/strict";
import test from "node:test";
import cases from "../data/cases.json" with { type: "json" };
import { opinionAuthorName } from "./format.mjs";
import { justiceProfile } from "./justice-profile.mjs";
import { JUSTICES, justiceBySlug, justicePath } from "./justices.mjs";
import { authorship, majorityRates, termsIn } from "./stats.mjs";

test("each sitting justice has a profile path and finite stats", () => {
  const terms = termsIn(cases);
  for (const justice of JUSTICES) {
    assert.equal(justiceBySlug(justice.slug)?.lastName, justice.lastName);
    assert.equal(justicePath(justice.lastName), `/justices/${justice.slug}`);
    const profile = justiceProfile(cases, justice.lastName);
    assert.ok(profile);
    const wrote = authorship(cases).find((row) => row.lastName === justice.lastName);
    const rate = majorityRates(cases).find((row) => row.lastName === justice.lastName);
    assert.equal(
      profile.opinions.majority.filter((item) => item.role === "majority_author").length,
      wrote.court,
    );
    assert.equal(profile.opinions.concurrences.length, wrote.concurrences);
    assert.equal(profile.opinions.dissents.length, wrote.dissents);
    assert.equal(profile.rate.rate, rate.rate);
    assert.equal(profile.peers.length, 8);
    assert.equal(profile.trend.length, terms.length);
    for (const peer of profile.peers) {
      assert.ok(peer.shared >= peer.same);
      if (peer.shared) assert.ok(peer.rate >= 0 && peer.rate <= 1);
    }
    for (const point of profile.trend) {
      if (point.score != null) assert.ok(Number.isFinite(point.score));
    }
    for (const item of profile.opinions.majority) {
      assert.equal(opinionAuthorName(cases.find((row) => row.id === item.id)), justice.lastName);
    }
  }
});

test("an unknown slug is not a justice", () => {
  assert.equal(justiceBySlug("scalia"), null);
  assert.equal(justiceProfile(cases, "Per curiam"), null);
});
