const catalogueControls = document.currentScript.parentElement;
catalogueControls.dataset.loading = "";
const saved = new URLSearchParams(location.search);
const secondaryFacets = saved.get("dept") || saved.get("tags")?.split(",").some(Boolean);
if (secondaryFacets || saved.get("type") || saved.get("examples") === "1")
  catalogueControls.dataset.savedFacets = "";
if (secondaryFacets) catalogueControls.dataset.savedSecondary = "";
// Release the reserved space if the filter script fails to load.
addEventListener("load", () => delete catalogueControls.dataset.loading, { once: true });
