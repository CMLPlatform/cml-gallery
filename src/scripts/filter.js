import { filterQuery, matches, readFilters } from "../lib/filter.ts";

const form = document.getElementById("project-filters");
const q = form.elements.namedItem("q");
const dept = form.elements.namedItem("dept");
const typeFilter = form.elements.namedItem("type");
const topicFacet = form.querySelector(".topic-facet");
const topicList = topicFacet.querySelector(".topic-options");
const trigger = document.getElementById("filter-trigger");
const panel = document.getElementById("filter-options");
const actions = form.querySelector(".filter-actions");
const activeFacets = document.getElementById("active-facets");
const resultLine = document.getElementById("result-line");
const empty = document.getElementById("empty");
const cards = [...document.querySelectorAll(".project-entry")].map((element) => {
  const { search, department, type, tags } = element.dataset;
  const link = element.querySelector("a");
  return {
    element,
    link,
    href: link.getAttribute("href"),
    data: { search, department, type, tags: tags.split("|").filter(Boolean) },
  };
});

const initial = readFilters(location.search);
const unlisted = [];
const defaultHidden = [...panel.querySelectorAll("[data-facet][hidden]")];

function restoreSelect(select, value) {
  if (![...select.options].some((option) => option.value === value)) {
    const option = new Option(`${value} (no projects)`, value);
    unlisted.push(option);
    select.add(option);
  }
  select.value = value;
  if (value) select.closest("[data-facet]").hidden = false;
}

function restoreTopics(values) {
  const topics = new Map(
    [...topicList.querySelectorAll("input")].map((input) => [input.value, input]),
  );
  for (const value of new Set(values)) {
    let input = topics.get(value);
    if (!input) {
      const label = document.createElement("label");
      input = document.createElement("input");
      input.type = "checkbox";
      input.name = "tags";
      input.value = value;
      label.append(input, ` ${value.replaceAll("-", " ")} (no projects)`);
      topicList.append(label);
      unlisted.push(label);
    }
    input.checked = true;
  }
  if (values.length) topicFacet.hidden = false;
}

q.value = initial.q;
restoreSelect(dept, initial.dept);
restoreSelect(typeFilter, initial.type);
restoreTopics(initial.tags);

function apply() {
  const topics = [...topicList.querySelectorAll("input:checked")];
  const filters = {
    q: q.value,
    dept: dept.value,
    type: typeFilter.value,
    tags: topics.map((input) => input.value),
  };
  const query = filterQuery(filters);
  const search = filterQuery(filters, location.search);
  let shown = 0;

  for (const { element, link, href, data } of cards) {
    element.hidden = !matches(data, filters);
    if (!element.hidden) shown++;
    link.setAttribute("href", href + query);
  }

  if (search !== location.search) {
    history.replaceState(history.state, "", location.pathname + search + location.hash);
  }

  const facets = [
    ...(dept.value ? [dept.selectedOptions[0].text] : []),
    ...(typeFilter.value ? [typeFilter.selectedOptions[0].text] : []),
    ...topics.map((input) => input.parentElement.textContent.trim()),
  ];
  activeFacets.hidden = facets.length === 0;
  activeFacets.textContent = facets.length ? `Active filters: ${facets.join(", ")}` : "";
  actions.hidden = !query;
  trigger.hidden = !panel.querySelector("[data-facet]:not([hidden])");

  const count = `${cards.length} ${cards.length === 1 ? "project" : "projects"}`;
  if (!query) resultLine.textContent = count;
  else resultLine.textContent = shown ? `${shown} of ${count}` : "No matching projects";
  empty.hidden = shown !== 0 || !query;
}

function setPanelOpen(open) {
  panel.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
}

trigger.addEventListener("click", () => {
  const open = panel.hidden;
  if (!open && panel.contains(document.activeElement)) {
    trigger.focus({ preventScroll: true });
  }
  setPanelOpen(open);
});
form.addEventListener("submit", (event) => event.preventDefault());
q.addEventListener("input", apply);
form.addEventListener("change", (event) => {
  if (event.target !== q) apply();
});

document.getElementById("show-results").addEventListener("click", () => {
  setPanelOpen(false);
  const firstMatch = cards.find(({ element }) => !element.hidden);
  (firstMatch?.link ?? q).focus();
});

document.getElementById("clear-filters").addEventListener("click", () => {
  setPanelOpen(false);
  topicFacet.open = false;
  form.reset();
  for (const item of unlisted) item.remove();
  for (const facet of defaultHidden) facet.hidden = true;
  q.focus();
  apply();
});

apply();
form.hidden = false;
