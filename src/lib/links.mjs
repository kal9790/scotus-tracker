// Official court and government sites open in a new tab. Other links,
// including pages on this site, stay where they are.

const COURT_HOST = /(^|\.)supremecourt\.gov$|(^|\.)govinfo\.gov$|(^|\.)uscourts\.gov$/i;

export function isOfficialCourtUrl(url) {
  try {
    const host = new URL(url).hostname;
    return COURT_HOST.test(host);
  } catch {
    return false;
  }
}

export function courtLinkProps(url) {
  if (!isOfficialCourtUrl(url)) return {};
  return { target: "_blank", rel: "noopener noreferrer" };
}
