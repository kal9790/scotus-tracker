// Labels for the offline lean file. The site does not fit the model.
// src/data/lean.json is copied in after a separate statistics workflow.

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
