// Lean scores shown on the site are computed here from syllabus lineups.
// The offline file src/data/lean.json is a separate model output. The page
// does not read it, because that file cannot be sliced by October Term.

import { JUSTICES } from "./justices.mjs";
import { lineupCases, sideOf } from "./stats.mjs";

export const ISSUE_LABELS = {
  abortion_sex_gender: "Abortion, sex, and gender",
  agency_power: "Agency power",
  criminal: "Criminal law",
  economic_other: "Economic and other",
  elections_voting: "Elections and voting",
  executive_power: "Executive power",
  federalism_tribes: "Federalism and tribes",
  free_speech: "Free speech",
  guns: "Guns",
  immigration: "Immigration",
  race_civil_rights: "Race and civil rights",
  religion: "Religion",
};

export function issueLabel(key) {
  if (ISSUE_LABELS[key]) return ISSUE_LABELS[key];
  return String(key)
    .split("_")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

export function justicesNamedInCases(cases) {
  const names = new Set();
  for (const item of cases) {
    if (item.listAuthorLastName) names.add(item.listAuthorLastName);
    for (const vote of item.justices ?? []) {
      if (vote?.lastName) names.add(vote.lastName);
    }
  }
  return names;
}

// Returns a list of problems. An empty list means the file can be drawn.
export function leanShapeErrors(lean, cases) {
  const errors = [];
  if (!lean || !Array.isArray(lean.justices)) {
    return ["lean.json is missing a justices array"];
  }
  const present = new Set();
  for (const justice of lean.justices) {
    if (!justice?.lastName) {
      errors.push("a justice row has no last name");
      continue;
    }
    present.add(justice.lastName);
    errors.push(...intervalErrors(justice.lastName, justice.score, justice.ci));
    const issues = justice.issues ?? {};
    for (const [key, issue] of Object.entries(issues)) {
      errors.push(...intervalErrors(`${justice.lastName} ${key}`, issue?.score, issue?.ci));
    }
  }
  for (const name of justicesNamedInCases(cases)) {
    if (!present.has(name)) errors.push(`${name} is in the opinions but not in lean.json`);
  }
  return errors;
}

function intervalErrors(label, score, ci) {
  if (!Array.isArray(ci) || ci.length !== 2 || typeof ci[0] !== "number" || typeof ci[1] !== "number") {
    return [`${label} is missing a two-number credible interval`];
  }
  if (typeof score !== "number") return [`${label} is missing a numeric score`];
  if (!(ci[0] <= score && score <= ci[1])) {
    return [`${label} score ${score} is outside its interval ${ci[0]} to ${ci[1]}`];
  }
  return [];
}

// Display labels only. The votes are not weighted by who appointed whom.
// After the positions are fit, the sign is chosen so this group sits on the
// positive side of the line, which the chart calls "more conservative outcomes."
const RIGHT_POLE = ["Thomas", "Alito", "Gorsuch", "Kavanaugh", "Barrett"];
const LEFT_POLE = ["Sotomayor", "Kagan", "Jackson"];

export function formatLeanScore(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return "0.00";
  const text = Math.abs(rounded).toFixed(2);
  return rounded > 0 ? `+${text}` : `−${text}`;
}

export function leanDomain(rows) {
  let low = 0;
  let high = 0;
  let any = false;
  for (const row of rows ?? []) {
    if (!Number.isFinite(row?.score)) continue;
    any = true;
    const start = Array.isArray(row.ci) && Number.isFinite(row.ci[0]) ? row.ci[0] : row.score;
    const end = Array.isArray(row.ci) && Number.isFinite(row.ci[1]) ? row.ci[1] : row.score;
    low = Math.min(low, start, row.score);
    high = Math.max(high, end, row.score);
  }
  if (!any) return null;
  const pad = ((high - low) || 1) * 0.08;
  const span = { low: low - pad, high: high + pad };
  if (!(span.high > span.low)) return null;
  return span;
}

// Largest algebraic eigenvector of a symmetric matrix.
// Jacobi is exact enough for nine justices and does not depend on a library.
export function largestEigenvector(matrix) {
  const n = matrix.length;
  if (!n) return [];
  const a = matrix.map((row) => row.slice());
  const vectors = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  );

  for (let sweep = 0; sweep < 32; sweep += 1) {
    let p = 0;
    let q = 1;
    let max = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const value = Math.abs(a[i][j]);
        if (value > max) {
          max = value;
          p = i;
          q = j;
        }
      }
    }
    if (!(max > 1e-12)) break;

    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = Math.sign(tau || 1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    a[p][p] = app - t * apq;
    a[q][q] = aqq + t * apq;
    a[p][q] = 0;
    a[q][p] = 0;

    for (let k = 0; k < n; k += 1) {
      if (k === p || k === q) continue;
      const aik = a[k][p];
      const aiq = a[k][q];
      const nextP = c * aik - s * aiq;
      const nextQ = s * aik + c * aiq;
      a[k][p] = nextP;
      a[p][k] = nextP;
      a[k][q] = nextQ;
      a[q][k] = nextQ;
    }

    for (let k = 0; k < n; k += 1) {
      const vip = vectors[k][p];
      const viq = vectors[k][q];
      vectors[k][p] = c * vip - s * viq;
      vectors[k][q] = s * vip + c * viq;
    }
  }

  let best = 0;
  for (let i = 1; i < n; i += 1) {
    if (a[i][i] > a[best][best]) best = i;
  }
  return vectors.map((row) => row[best]);
}

function dividedVotes(cases) {
  const rows = [];
  for (const item of lineupCases(cases)) {
    if (item.unanimous !== false) continue;
    const row = {};
    for (const vote of item.justices ?? []) {
      const side = sideOf(vote?.role);
      if (side === "with") row[vote.lastName] = 1;
      else if (side === "against") row[vote.lastName] = -1;
    }
    const values = Object.values(row);
    if (values.includes(1) && values.includes(-1)) rows.push(row);
  }
  return rows;
}

function agreementMatrix(votes, names) {
  const n = names.length;
  const matrix = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = i; j < n; j += 1) {
      let total = 0;
      let count = 0;
      const a = names[i];
      const b = names[j];
      for (const row of votes) {
        if (row[a] == null || row[b] == null) continue;
        total += row[a] * row[b];
        count += 1;
      }
      const value = count ? total / count : 0;
      matrix[i][j] = value;
      matrix[j][i] = value;
    }
  }
  return matrix;
}

function meanOf(scores, names) {
  const values = names.map((name) => scores[name]).filter((value) => Number.isFinite(value));
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function orientScores(scores) {
  const next = { ...scores };
  const right = meanOf(next, RIGHT_POLE);
  const left = meanOf(next, LEFT_POLE);
  let flip = false;
  if (right != null && left != null) flip = right < left;
  else if (Number.isFinite(next.Thomas)) flip = next.Thomas < 0;
  else if (Number.isFinite(next.Jackson)) flip = next.Jackson > 0;
  if (!flip) return next;
  for (const name of Object.keys(next)) {
    if (Number.isFinite(next[name])) next[name] = -next[name];
  }
  return next;
}

function scaleScores(scores) {
  const values = Object.values(scores).filter((value) => Number.isFinite(value));
  if (values.length < 2) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  const sd = Math.sqrt(variance);
  if (!(sd > 1e-8)) return null;
  const next = {};
  for (const [name, value] of Object.entries(scores)) {
    next[name] = Number.isFinite(value) ? (value - mean) / sd : null;
  }
  return next;
}

function alignTo(reference, scores) {
  let dot = 0;
  for (const name of Object.keys(reference)) {
    if (Number.isFinite(reference[name]) && Number.isFinite(scores[name])) {
      dot += reference[name] * scores[name];
    }
  }
  if (dot >= 0) return scores;
  const next = {};
  for (const [name, value] of Object.entries(scores)) {
    next[name] = Number.isFinite(value) ? -value : value;
  }
  return next;
}

function placedScores(votes, names) {
  if (votes.length === 0) return null;
  const vector = largestEigenvector(agreementMatrix(votes, names));
  if (vector.length !== names.length || vector.some((value) => !Number.isFinite(value))) return null;
  const raw = {};
  names.forEach((name, index) => {
    const voted = votes.some((row) => row[name] != null);
    raw[name] = voted ? vector[index] : null;
  });
  return scaleScores(orientScores(raw));
}

function jackknifeIntervals(votes, names, point) {
  const bands = {};
  if (votes.length < 3) return bands;
  const replicates = [];
  for (let index = 0; index < votes.length; index += 1) {
    const subset = votes.filter((_, item) => item !== index);
    const scores = placedScores(subset, names);
    if (!scores) continue;
    replicates.push(alignTo(point, scores));
  }
  if (replicates.length < 2) return bands;
  for (const name of names) {
    if (!Number.isFinite(point[name])) continue;
    const samples = replicates.map((row) => row[name]).filter((value) => Number.isFinite(value));
    if (samples.length < 2) continue;
    const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const sumSquares = samples.reduce((sum, value) => sum + (value - mean) ** 2, 0);
    const se = Math.sqrt(((samples.length - 1) / samples.length) * sumSquares);
    if (!Number.isFinite(se)) continue;
    let low = point[name] - 1.96 * se;
    let high = point[name] + 1.96 * se;
    if (low > point[name]) low = point[name];
    if (high < point[name]) high = point[name];
    bands[name] = [low, high];
  }
  return bands;
}

// One score per justice from divided, fully read lineups in `cases`.
// Unanimous cases are left out. A recusal or a vote on both sides is left out
// of that case. Zero is the average of the justices who voted. One unit is
// their spread. A justice with no such vote has a null score, not zero.
export function alignmentScores(cases) {
  const names = JUSTICES.map((justice) => justice.lastName);
  const votes = dividedVotes(cases ?? []);
  const point = placedScores(votes, names);
  const bands = point ? jackknifeIntervals(votes, names, point) : {};
  const rows = JUSTICES.map((justice) => {
    let n = 0;
    for (const row of votes) {
      if (row[justice.lastName] != null) n += 1;
    }
    const score = point && Number.isFinite(point[justice.lastName]) ? point[justice.lastName] : null;
    const ci = score != null && bands[justice.lastName] ? bands[justice.lastName] : null;
    return {
      lastName: justice.lastName,
      fullName: justice.fullName,
      score,
      ci,
      n,
      lowN: n < 5,
    };
  });
  return {
    divided: votes.length,
    ready: Boolean(point),
    rows,
  };
}
