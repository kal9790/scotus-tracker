// The stats pages are plain files. Each October Term is already rendered,
// hidden, and this script only shows the one named in the address bar.
export function setupStatsTerm() {
  const select = document.querySelector("#stats-term");
  if (!select) return;

  const panels = document.querySelectorAll("[data-term-panel]");
  const links = document.querySelectorAll("[data-stats-link]");
  const known = new Set([...select.options].map((option) => option.value));

  function apply(id, writeUrl) {
    const term = known.has(id) ? id : "all";
    select.value = term;
    for (const panel of panels) {
      panel.hidden = panel.getAttribute("data-term-panel") !== term;
    }
    for (const link of links) {
      const path = link.getAttribute("data-stats-link");
      if (!path) continue;
      link.setAttribute("href", term === "all" ? path : `${path}?term=${encodeURIComponent(term)}`);
    }
    if (!writeUrl) return;
    const url = new URL(window.location.href);
    if (term === "all") url.searchParams.delete("term");
    else url.searchParams.set("term", term);
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== next) {
      history.replaceState(null, "", next);
    }
  }

  const params = new URLSearchParams(window.location.search);
  const requested = params.get("term");
  const term = requested && known.has(requested) ? requested : "all";
  apply(term, requested != null && requested !== term);

  select.addEventListener("change", () => apply(select.value, true));
  select.form?.addEventListener("submit", (event) => {
    event.preventDefault();
    apply(select.value, true);
  });
}
