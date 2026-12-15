import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import cases from "../data/cases.json" with { type: "json" };
import { contrastRatio, paintCell } from "./heat.mjs";
import { JUSTICES } from "./justices.mjs";
import { agreement, casesForTerm, termsIn } from "./stats.mjs";

function ratio(paint) {
  return contrastRatio(paint.color, paint.background);
}

test("every agreement cell clears WCAG AA, including the smaller line at full opacity", () => {
  const css = readFileSync(new URL("../styles/global.css", import.meta.url), "utf8");
  assert.match(css, /\.heat td small \{[^}]*opacity:\s*1/);

  const views = [
    { id: "all", cases },
    ...termsIn(cases).map((term) => ({ id: String(term), cases: casesForTerm(cases, term) })),
  ];
  let checked = 0;
  let worst = Infinity;
  for (const view of views) {
    const matrix = agreement(view.cases);
    for (const row of JUSTICES) {
      for (const column of JUSTICES) {
        if (row.lastName === column.lastName) continue;
        const cell = matrix.cells[row.lastName][column.lastName];
        if (!cell?.shared) continue;
        const paint = paintCell(cell.same, cell.shared);
        const score = ratio(paint);
        checked += 1;
        if (score < worst) worst = score;
        assert.ok(
          score >= 4.5,
          `${view.id} ${row.lastName}/${column.lastName} ${cell.same}/${cell.shared} is ${score.toFixed(2)}:1`,
        );
      }
    }
  }
  assert.ok(checked >= 72, `expected the all-terms matrix among ${checked} cells`);
  assert.ok(worst >= 4.5, `worst cell ${worst}`);
});

test("the cream-to-navy scale stays readable at every agreement rate", () => {
  for (let same = 0; same <= 1000; same += 1) {
    const paint = paintCell(same, 1000);
    const score = ratio(paint);
    assert.ok(score >= 4.5, `rate ${same / 1000} is ${score.toFixed(2)}:1`);
  }
  const quiet = paintCell(0, 0);
  assert.ok(ratio(quiet) >= 4.5);
});
