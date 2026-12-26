// A docket refresh must not blank a saved lower-court record when the
// public docket page cannot be read, or when the new parse is empty
// for a docket that already has court metadata or official PDF links.

export function pdfLinkCount(record) {
  return (record?.opinions ?? []).filter((opinion) => opinion?.pdfUrl).length;
}

export function hasSavedLowerCourtData(record) {
  if (!record) return false;
  if (record.lowerCourt) return true;
  if (pdfLinkCount(record) > 0) return true;
  if ((record.caseNumbers ?? []).length > 0) return true;
  return Boolean(record.status && record.status !== "unread");
}

export function preserveLowerCourtRecord(previous, next) {
  if (!previous) return next;
  if (!next) return previous;
  if (next.status === "unread" && hasSavedLowerCourtData(previous)) return previous;
  if (!next.lowerCourt && previous.lowerCourt) return previous;
  if (pdfLinkCount(previous) > pdfLinkCount(next) && hasSavedLowerCourtData(previous)) {
    return {
      ...previous,
      retrieved: previous.retrieved ?? next.retrieved,
    };
  }
  return next;
}

export function countLowerCourtPdfs(records) {
  return Object.values(records ?? {}).reduce((sum, record) => sum + pdfLinkCount(record), 0);
}

export function countPopulatedLowerCourts(records) {
  return Object.values(records ?? {}).filter((record) => hasSavedLowerCourtData(record)).length;
}

export function lowerCourtRefreshSafe(previous, next) {
  const previousPdfs = countLowerCourtPdfs(previous);
  const nextPdfs = countLowerCourtPdfs(next);
  const previousPopulated = countPopulatedLowerCourts(previous);
  const nextPopulated = countPopulatedLowerCourts(next);
  if (previousPdfs >= 10 && nextPdfs < previousPdfs * 0.9) {
    return {
      ok: false,
      reason: `lower-court PDF links dropped from ${previousPdfs} to ${nextPdfs}`,
    };
  }
  if (previousPopulated >= 10 && nextPopulated < previousPopulated * 0.9) {
    return {
      ok: false,
      reason: `populated lower-court records dropped from ${previousPopulated} to ${nextPopulated}`,
    };
  }
  return { ok: true, reason: null };
}
