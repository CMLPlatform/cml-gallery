import { filterQuery, matchesFacets, readFilters } from "../lib/filter.ts";
import { createSearch } from "../lib/search.ts";

const form = document.getElementById("project-filters");
const q = form.elements.namedItem("q");
const dept = form.elements.namedItem("dept");
const typeFilter = form.elements.namedItem("type");
const categories = document.getElementById("filter-categories");
const topicTrigger = document.getElementById("topic-trigger");
const topicPane = document.getElementById("topic-pane");
const topicBack = document.getElementById("topic-back");
const topicSearch = document.getElementById("topic-search");
const topicList = topicPane.querySelector(".topic-options");
const topicEmpty = document.getElementById("topic-empty");
const topicSearchStatus = document.getElementById("topic-search-status");
const topicWordBreak = /[\s-]+/;
const trigger = document.getElementById("filter-trigger");
const panel = document.getElementById("filter-options");
const activeCount = document.getElementById("filter-count");
const activeCountDetail = document.getElementById("filter-count-detail");
const actions = form.querySelector(".filter-actions");
const resultsHeading = document.getElementById("project-index-title");
const activeFacets = document.getElementById("active-facets");
const resultLine = document.getElementById("result-line");
const empty = document.getElementById("empty");
const emptyHelp = empty.querySelector("p");
const defaultEmptyHelp = emptyHelp.textContent;
const resetCatalogue = document.getElementById("reset-catalogue");
const clearSearch = document.getElementById("clear-search");
const clearFilters = document.getElementById("clear-filters");
const proposalNote = document.getElementById("proposal-note");
const register = document.getElementById("project-register");
const cards = [...register.children].map((element) => {
  const { doi, search, searchAliases, department, type, tags } = element.dataset;
  const links = [...element.querySelectorAll("[data-catalogue-link]")].map((anchor) => {
    const { pathname, hash } = new URL(anchor.href);
    return { link: anchor, pathname, hash };
  });
  const { link } = links[0];
  return {
    element,
    link,
    links,
    name: link.textContent.trim(),
    search,
    searchAliases: searchAliases ? JSON.parse(searchAliases) : undefined,
    doi,
    data: { department, type, tags: tags.split("|").filter(Boolean) },
  };
});

const rank = createSearch(cards);
let firstResult;
let facetKey;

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
      const text = document.createElement("span");
      text.textContent = `${value.replaceAll("-", " ")} (no projects)`;
      label.append(input, text);
      topicList.append(label);
      unlisted.push(label);
    }
    input.checked = true;
  }
  if (values.length) topicTrigger.hidden = false;
}

q.value = initial.q;
restoreSelect(dept, initial.dept);
restoreSelect(typeFilter, initial.type);
restoreTopics(initial.tags);

function focusFilters() {
  (trigger.hidden ? resultsHeading : trigger).focus();
}

function updateActiveFacets(topics) {
  const facets = [
    ...(typeFilter.value ? [{ input: typeFilter, kind: "project type", label: typeFilter.selectedOptions[0].text }] : []),
    ...(dept.value ? [{ input: dept, kind: "department", label: dept.selectedOptions[0].text }] : []),
    ...topics.map((input) => ({ input, kind: "topic", label: input.parentElement.textContent.trim() })),
  ];
  const key = JSON.stringify(facets.map(({ kind, label }) => [kind, label]));
  if (facetKey !== key) {
    facetKey = key;
    activeFacets.replaceChildren(...facets.map(({ input, kind, label }, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "active-filter";
      button.setAttribute("aria-label", `Remove ${kind}: ${label}`);
      button.title = `Remove ${kind}: ${label}`;
      const text = document.createElement("span");
      text.textContent = label;
      button.append(text);
      button.addEventListener("click", () => {
        if (input === dept || input === typeFilter) input.value = "";
        else input.checked = false;
        apply();
        const next = activeFacets.children[Math.min(index, activeFacets.children.length - 1)];
        if (next) next.focus();
        else focusFilters();
      });
      return button;
    }));
  }
  actions.hidden = facets.length === 0;
  activeCount.hidden = facets.length === 0;
  activeCount.textContent = facets.length || "";
  activeCountDetail.textContent = facets.length
    ? `${facets.length} active ${facets.length === 1 ? "filter" : "filters"}`
    : "";
  return facets.length;
}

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
    for (const { link, pathname, hash } of card.links) {
      link.setAttribute("href", pathname + query + hash);
    }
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

  const facetCount = updateActiveFacets(topics);
  clearSearch.hidden = !q.value;
  if (proposalNote) proposalNote.hidden = !results.some(({ element }) => element.hasAttribute("data-proposal"));
  trigger.hidden = !panel.querySelector("[data-facet]:not([hidden])");

  const count = `${cards.length} ${cards.length === 1 ? "project" : "projects"}`;
  const shown = results.length;
  const message = !query ? count : shown ? `${shown} of ${count}` : "No matching projects";
  if (resultLine.textContent.trim() !== message) resultLine.textContent = message;
  empty.hidden = shown !== 0 || !query;
  if (!empty.hidden) {
    emptyHelp.textContent = facetCount
      ? (queryText ? "Try a different search or clear the filters." : "Try fewer filters or clear them to see all projects.")
      : defaultEmptyHelp;
  }
}

function filterTopics() {
  const words = topicSearch.value.toLowerCase().trim().split(topicWordBreak).filter(Boolean);
  let visible = 0;
  for (const option of topicList.children) {
    const text = option.textContent.toLowerCase();
    option.hidden = !words.every((word) => text.includes(word));
    if (!option.hidden) visible++;
  }
  topicEmpty.hidden = visible !== 0;
  const message = words.length ? `${visible} matching ${visible === 1 ? "topic" : "topics"}` : "";
  if (topicSearchStatus.textContent !== message) topicSearchStatus.textContent = message;
  topicList.scrollTop = 0;
}

function setTopicPane(open) {
  categories.hidden = open;
  topicPane.hidden = !open;
  if (!open) {
    topicSearch.value = "";
    filterTopics();
  }
}

topicTrigger.addEventListener("click", () => {
  setTopicPane(true);
  topicBack.focus();
});

topicBack.addEventListener("click", () => {
  setTopicPane(false);
  topicTrigger.focus();
});

topicSearch.addEventListener("input", filterTopics);

function setPanelOpen(open) {
  panel.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
  if (!open) setTopicPane(false);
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
  if (document.activeElement === topicSearch) {
    topicList.querySelector("label:not([hidden]) input")?.focus();
  } else if (document.activeElement === q && q.value.trim() && firstResult) {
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
  if (event.target !== q && event.target !== topicSearch) apply();
});

form.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" && !event.defaultPrevented && !event.isComposing && !panel.hidden &&
    (panel.contains(event.target) || event.target === trigger)
  ) {
    event.preventDefault();
    if (!topicPane.hidden && topicPane.contains(event.target)) {
      topicBack.click();
    } else {
      setPanelOpen(false);
      focusFilters();
    }
  }
});

clearSearch.addEventListener("click", () => {
  q.value = "";
  q.focus();
  apply();
});

function resetFilters(searchText) {
  setPanelOpen(false);
  form.reset();
  q.value = searchText;
  for (const item of unlisted.splice(0)) item.remove();
  for (const facet of defaultHidden) facet.hidden = true;
  apply();
}

clearFilters.addEventListener("click", () => {
  resetFilters(q.value);
  focusFilters();
});

resetCatalogue.addEventListener("click", () => {
  resetFilters("");
  resultsHeading.focus();
});

apply();
form.hidden = false;
