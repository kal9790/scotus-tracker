// Show or hide decision cards as the reader types and picks filters.
// The cards themselves are already in the HTML, so the list still works
// if this script never runs.

export function setupFilters() {
  const form = document.querySelector("#filters");
  const cards = [...document.querySelectorAll(".case-card")];
  const count = document.querySelector("#count");
  if (!form || !count) return;

  const apply = () => {
    const nameQuery = form.query.value.trim().toLowerCase();
    const term = form.term.value;
    const justice = form.justice.value;
    const split = form.split.value;
    const kind = form.kind.value;
    let shown = 0;

    for (const card of cards) {
      const haystack = `${card.dataset.name} ${card.dataset.docket}`;
      const justices = card.dataset.justices || "";
      const cardSplit = card.dataset.split || "";
      const status = card.dataset.status || "";
      let ok = true;
      if (nameQuery && !haystack.includes(nameQuery)) ok = false;
      if (term && card.dataset.term !== term) ok = false;
      if (justice && !justices.split(" ").includes(justice)) ok = false;
      if (kind && card.dataset.kind !== kind) ok = false;
      if (split === "unlisted" && status === "complete") ok = false;
      if (split === "none" && !(status === "complete" && !cardSplit)) ok = false;
      if (split && split !== "unlisted" && split !== "none" && cardSplit !== split) ok = false;
      card.hidden = !ok;
      if (ok) shown += 1;
    }

    const noun = shown === 1 ? "opinion" : "opinions";
    if (shown !== cards.length) count.textContent = `Showing ${shown} of ${cards.length} opinions.`;
    else count.textContent = `Showing all ${cards.length} ${noun}.`;
  };

  form.addEventListener("input", apply);
  form.addEventListener("change", apply);
  apply();
}
