import { filterQuery, matchesFacets, readFilters } from "../lib/filter.ts";
import { createSearch } from "../lib/search.ts";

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
const emptyHelp = empty.querySelector("p");
const clearSearch = document.getElementById("clear-search");
const clearFilters = document.getElementById("clear-filters");
const proposalNote = document.getElementById("proposal-note");
const register = document.getElementById("project-register");
const cards = [...register.children].map((element) => {
  const { search, department, type, tags } = element.dataset;
  const link = element.querySelector("a");
  return {
    element,
    link,
    href: link.getAttribute("href"),
    name: link.textContent.trim(),
    search,
    data: { department, type, tags: tags.split("|").filter(Boolean) },
  };
});

const rank = createSearch(cards);
let firstResult;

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
  const queryText = filters.q.trim();
  const candidates = cards.filter(({ data }) => matchesFacets(data, filters));
  const results = rank(queryText, candidates);
  const visible = new Set(results);
  firstResult = results[0]?.link;

  for (const card of cards) {
    card.element.hidden = !visible.has(card);
    card.link.setAttribute("href", card.href + query);
  }

  // Put the rank order in the DOM, so keyboard and screen-reader order match the list.
  let next = register.firstElementChild;
  for (const { element } of results) {
    if (element === next) next = next.nextElementSibling;
    else register.insertBefore(element, next);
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
  actions.hidden = facets.length === 0;
  clearSearch.hidden = !q.value;
  if (proposalNote) proposalNote.hidden = !results.some(({ element }) => element.hasAttribute("data-proposal"));
  trigger.hidden = !panel.querySelector("[data-facet]:not([hidden])");

  const count = `${cards.length} ${cards.length === 1 ? "project" : "projects"}`;
  const shown = results.length;
  const message = !query ? count : shown ? `${shown} of ${count}` : "No matching projects";
  if (resultLine.textContent.trim() !== message) resultLine.textContent = message;
  empty.hidden = shown !== 0 || !query;
  if (!empty.hidden) {
    emptyHelp.textContent = facets.length
      ? (queryText ? "Try a different search or clear the filters." : "Try fewer filters or clear them to see all projects.")
      : "Try a project name or a topic such as recycling.";
  }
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
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (document.activeElement === q && q.value.trim() && firstResult) {
    setPanelOpen(false);
    firstResult.focus();
  }
});
q.addEventListener("input", apply);
q.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && q.value && !event.isComposing) {
    event.preventDefault();
    clearSearch.click();
  }
});
form.addEventListener("change", (event) => {
  if (event.target !== q) apply();
});

document.getElementById("show-results").addEventListener("click", () => {
  setPanelOpen(false);
  (firstResult ?? q).focus();
});

clearSearch.addEventListener("click", () => {
  q.value = "";
  q.focus();
  apply();
});

clearFilters.addEventListener("click", () => {
  setPanelOpen(false);
  topicFacet.open = false;
  const searchText = q.value;
  form.reset();
  q.value = searchText;
  for (const item of unlisted) item.remove();
  for (const facet of defaultHidden) facet.hidden = true;
  q.focus();
  apply();
});

apply();
form.hidden = false;
