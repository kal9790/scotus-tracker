// Show or hide decision cards from the controls and the address bar.
// The cards and the search index are already in the page.

import {
  bannerText,
  emptyFilters,
  filtersFromSearch,
  hasActiveFilters,
  matchesDecision,
  resultLine,
  searchFromFilters,
} from "../lib/decisions-filter.mjs";

export function setupFilters() {
  const form = document.querySelector("#filters");
  const count = document.querySelector("#count");
  const banner = document.querySelector("#filter-banner");
  const summary = document.querySelector("#filter-summary");
  const roleField = document.querySelector("#role-field");
  const agreeField = document.querySelector("#agree-field");
  const clearButton = document.querySelector("#clear-filters");
  const indexNode = document.querySelector("#decision-index");
  if (!form || !count || !indexNode) return;

  const facets = new Map(JSON.parse(indexNode.textContent).map((row) => [row.id, row]));
  const cards = [...document.querySelectorAll(".case-card")];
  const agree = agreeField?.querySelector("select");

  function read() {
    const filters = {
      ...emptyFilters(),
      query: form.q.value.trim(),
      term: form.term.value,
      disposition: form.disposition.value,
      justice: form.justice.value,
      role: form.role.value,
      split: form.split.value,
      agree: agree?.value || "all",
    };
    const fromUrl = filtersFromSearch(window.location.search);
    filters.pair = fromUrl.pair;
    if (!filters.justice || filters.justice === "Per curiam") filters.role = "";
    if (!filters.pair) filters.agree = "all";
    return filters;
  }

  function writeControls(filters) {
    form.q.value = filters.query;
    form.term.value = filters.term;
    form.disposition.value = filters.disposition;
    form.justice.value = filters.justice;
    form.role.value = filters.role || "author";
    form.split.value = filters.split;
    if (agree) agree.value = filters.agree || "all";
    if (roleField) roleField.hidden = !filters.justice || filters.justice === "Per curiam";
    if (agreeField) agreeField.hidden = !filters.pair;
  }

  function apply(filters, writeUrl) {
    writeControls(filters);
    let shown = 0;
    for (const card of cards) {
      const row = facets.get(card.dataset.id);
      const ok = row ? matchesDecision(row, filters) : false;
      card.hidden = !ok;
      if (ok) shown += 1;
    }
    count.textContent = resultLine(shown, cards.length, filters);
    if (banner && summary) {
      const active = hasActiveFilters(filters);
      banner.hidden = !active;
      summary.textContent = active ? bannerText(filters) : "";
    }
    if (!writeUrl) return;
    const next = `/${searchFromFilters(filters)}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== next) history.replaceState(null, "", next);
  }

  function currentFilters() {
    const filters = read();
    if (filters.justice && filters.justice !== "Per curiam" && !filters.role) filters.role = form.role.value || "author";
    return filters;
  }

  form.addEventListener("input", () => apply(currentFilters(), true));
  form.addEventListener("change", () => apply(currentFilters(), true));
  agree?.addEventListener("change", () => apply(currentFilters(), true));
  clearButton?.addEventListener("click", () => {
    apply(emptyFilters(), true);
  });

  const initial = filtersFromSearch(window.location.search);
  apply(initial, false);
}
