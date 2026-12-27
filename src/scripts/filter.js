import { filterQuery, matchesFacets, readFilters } from "../lib/filter.ts";
import { createSearch, searchWords } from "../lib/search.ts";
import { shareResults } from "./share-results.js";

const searchForm = document.getElementById("catalogue-search");
const filterControls = document.getElementById("project-filters");
const q = searchForm.elements.namedItem("q");
const dept = filterControls.querySelector("select[name=dept]");
const typeChoices = [...filterControls.querySelectorAll("[data-type-choice]")];
const trigger = document.getElementById("filter-trigger");
const examplesToggle = document.getElementById("worked-examples");
const activeFacets = document.getElementById("active-facets");
const activeActions = activeFacets.parentElement;
const pageFacets = document.getElementById("page-active-facets");

function updateFacetPager() {
  const width = activeFacets.clientWidth;
  // A full-width lane keeps the pager on a separate row.
  const available = width < activeActions.clientWidth ? width + pageFacets.offsetWidth : width;
  const hasOverflow = activeFacets.scrollWidth - available > 1;
  const hadFocus = document.activeElement === pageFacets;
  pageFacets.hidden = !hasOverflow;
  if (hadFocus && !hasOverflow) activeFacets.querySelector("button")?.focus();
  const atEnd = activeFacets.scrollWidth - activeFacets.clientWidth - activeFacets.scrollLeft <= 1;
  pageFacets.toggleAttribute("data-at-end", atEnd);
  const label = atEnd ? "Back to first active filters" : "See more active filters";
  pageFacets.setAttribute("aria-label", label);
  pageFacets.title = label;
}

activeFacets.addEventListener("scroll", updateFacetPager);
pageFacets.addEventListener("click", () => {
  if (pageFacets.hasAttribute("data-at-end")) activeFacets.scrollLeft = 0;
  else activeFacets.scrollLeft += Math.max(1, activeFacets.clientWidth - 20);
});
new ResizeObserver(updateFacetPager).observe(activeFacets);
const secondaryCount = document.getElementById("filter-count");
const secondaryCountDetail = document.getElementById("filter-count-detail");
const resultsHeading = document.getElementById("catalogue-results-title");
const resultLine = document.getElementById("result-line");
const empty = document.getElementById("empty");
const emptyHelp = empty.querySelector("p");
const defaultEmptyHelp = emptyHelp.textContent;
const recoverEmpty = document.getElementById("recover-empty");
const resetCatalogue = document.getElementById("reset-catalogue");
const clearSearch = document.getElementById("clear-search");
const clearFilters = document.getElementById("clear-filters");
const clearSheetFilters = document.getElementById("clear-sheet-filters");
const filterPanelCount = document.getElementById("filter-result-count");
const viewResults = document.getElementById("view-filter-results");
const topicsField = document.getElementById("project-topics");
const topicList = topicsField.querySelector(".topic-options");
const register = document.getElementById("project-register");

function returnTarget(hash) {
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  if (!id.startsWith("project-")) return null;
  const item = document.getElementById(id);
  return !item || item.parentElement === register ? { item } : null;
}

const initialReturn = returnTarget(location.hash);
const initialResults = location.hash === `#${resultsHeading.id}`;

const cards = [...register.children].map((element) => {
  const { searchRecord, department, type, tags } = element.dataset;
  const links = [...element.querySelectorAll("[data-catalogue-link]")].map((anchor) => ({
    link: anchor,
    url: new URL(anchor.href),
  }));
  return {
    ...JSON.parse(searchRecord),
    element,
    link: links[0].link,
    links,
    data: {
      department,
      type,
      tags: [...new Set(tags.split("|").filter(Boolean))],
      hasExample: Boolean(element.querySelector("[data-catalogue-example]")),
    },
  };
});

const rank = createSearch(cards);
const updateResultsShare = shareResults();
const unlistedTopics = new Map();
let unlistedDepartment;
const topicInputs = () => [...topicList.querySelectorAll("input")];
const labelFor = (input) => input.labels[0].querySelector(".topic-name").textContent.trim();
const projectCount = (n) => `${n} ${n === 1 ? "project" : "projects"}`;
const count = projectCount(cards.length);
const deptLabel = document.getElementById("department-filter");
const deptIsOptional = deptLabel.hidden;
const topicsAreOptional = topicsField.hidden;
const typeLabels = new Map(
  typeChoices.map((button) => [
    button.dataset.typeChoice,
    button.querySelector(".type-label")?.textContent,
  ]),
);
let selectedType;
let examplesOnly;
let firstResult;
let emptyRecovery;
let activeKey;
let pendingUrlUpdate;
let renderedFilters;

function updateUrl(filters, defer) {
  clearTimeout(pendingUrlUpdate);
  const write = () => {
    const search = filterQuery(filters, location.search);
    const hash = returnTarget(location.hash)?.item?.hidden
      ? "#catalogue-results-title"
      : location.hash;
    if (search === location.search && hash === location.hash) return;
    try {
      history.replaceState(history.state, "", location.pathname + search + hash);
    } catch (error) {
      // A refused History write must not interrupt filtering or result links.
      if (
        !(error instanceof DOMException) ||
        !["SecurityError", "QuotaExceededError"].includes(error.name)
      ) {
        throw error;
      }
    }
  };

  // Browsers can limit frequent History writes while a reader is typing.
  if (defer) pendingUrlUpdate = setTimeout(write, 200);
  else write();
}

function syncFacetOptions(department, tags) {
  if (unlistedDepartment && unlistedDepartment.value !== department) {
    unlistedDepartment.remove();
    unlistedDepartment = undefined;
  }
  for (const [value, label] of unlistedTopics) {
    if (tags.has(value)) continue;
    label.remove();
    unlistedTopics.delete(value);
  }
  deptLabel.hidden = deptIsOptional && !department;
  topicsField.hidden = topicsAreOptional && tags.size === 0;
  trigger.hidden = deptLabel.hidden && topicsField.hidden;
}

function restoreFilters(filters) {
  q.value = filters.q;
  selectedType = filters.type;
  examplesOnly = filters.examples;
  const tags = new Set(filters.tags);
  syncFacetOptions(filters.dept, tags);
  if (filters.dept && ![...dept.options].some(({ value }) => value === filters.dept)) {
    unlistedDepartment = new Option(`${filters.dept} (no projects)`, filters.dept);
    dept.add(unlistedDepartment);
  }
  dept.value = filters.dept;
  const inputs = new Map(topicInputs().map((input) => [input.value, input]));
  for (const input of inputs.values()) input.checked = tags.has(input.value);
  for (const value of tags) {
    if (inputs.has(value)) continue;
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "tags";
    input.value = value;
    input.checked = true;
    const text = document.createElement("span");
    text.className = "topic-name";
    text.textContent = `${value.replaceAll("-", " ")} (no projects)`;
    label.append(input, text);
    unlistedTopics.set(value, label);
    topicList.append(label);
  }
}

function restorePanelFocus(focused) {
  if (panel.hidden) return;
  if (trigger.hidden) closePanel(resultsHeading);
  else if (focused?.name === "tags" && (!focused.isConnected || focused.closest("label")?.hidden)) {
    (topicsField.hidden ? panelTitle : topicSearch).focus();
  } else if (focused === dept && deptLabel.hidden) panelTitle.focus();
}

function syncEditedFacetOptions() {
  const focused = document.activeElement;
  const tags = new Set(topicInputs().filter((input) => input.checked).map((input) => input.value));
  syncFacetOptions(dept.value, tags);
  filterTopics();
  restorePanelFocus(focused);
}

function focusNextFacet(index, kind) {
  const next = activeFacets.children[Math.min(index, activeFacets.children.length - 1)];
  const fallback = kind === "filter" && examplesToggle
    ? examplesToggle
    : trigger.hidden ? resultsHeading : trigger;
  (next ?? fallback).focus();
}

function updateActiveFacets(topics) {
  const facets = [
    ...(selectedType
      ? [
          {
            kind: "project type",
            value: selectedType,
            label: typeLabels.get(selectedType) ?? `${selectedType} (no projects)`,
            unlisted: !typeLabels.has(selectedType),
          },
        ]
      : []),
    ...(dept.value
      ? [
          {
            input: dept,
            kind: "department",
            value: dept.value,
            label: dept.selectedOptions[0].text,
            unlisted: dept.value === unlistedDepartment?.value,
          },
        ]
      : []),
    ...(examplesOnly ? [{ input: examplesToggle, kind: "filter", value: "examples", label: "Worked examples" }] : []),
    ...topics.map((input) => ({
      input,
      kind: "topic",
      value: input.value,
      label: labelFor(input),
      unlisted: unlistedTopics.has(input.value),
    })),
  ];
  const key = JSON.stringify(facets.map(({ kind, value, label, unlisted }) => [kind, value, label, unlisted]));
  const changed = activeKey !== key;
  if (changed) {
    activeKey = key;
    activeFacets.replaceChildren(
      ...facets.map(({ input, kind, value, label, unlisted }, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "active-filter";
        button.dataset.facetKind = kind;
        button.dataset.facetValue = value;
        button.toggleAttribute("data-unlisted", Boolean(unlisted));
        const chipLabel = unlisted ? `Unlisted: ${label}` : label;
        button.setAttribute("aria-label", `Remove ${kind}: ${chipLabel}`);
        button.title = `Remove ${kind}: ${chipLabel}`;
        const text = document.createElement("span");
        text.textContent = chipLabel;
        button.append(text);
        button.addEventListener("click", () => {
          if (kind === "filter") examplesOnly = false;
          else if (!input) selectedType = "";
          else if (input === dept) dept.value = "";
          else input.checked = false;
          if (input && kind !== "filter") syncEditedFacetOptions();
          apply();
          focusNextFacet(index, kind);
        });
        return button;
      }),
    );
  }
  activeActions.hidden = facets.length === 0;
  if (changed) updateFacetPager();
  const secondary = topics.length + Number(Boolean(dept.value));
  secondaryCount.hidden = secondary === 0;
  secondaryCount.textContent = secondary || "";
  secondaryCountDetail.textContent = secondary
    ? `${secondary} active ${secondary === 1 ? "filter" : "filters"}`
    : "";
}

function updateTopicCounts(inputs, ranked, type) {
  const counts = new Map();
  for (const { data } of ranked) {
    if (type && data.type !== type) continue;
    for (const tag of data.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  for (const input of inputs) {
    const total = input.labels[0].querySelector(".topic-total");
    if (!total) continue;
    const available = counts.get(input.value) ?? 0;
    if (total.textContent === String(available)) continue;
    total.textContent = available;
    input.labels[0].querySelector(".topic-count").textContent = projectCount(available);
  }
}

function apply({ deferUrl = false, syncUrl = true } = {}) {
  const topicOptions = topicInputs();
  const topics = topicOptions.filter((checkbox) => checkbox.checked);
  const filters = {
    q: q.value,
    dept: dept.value,
    type: selectedType,
    tags: topics.map((input) => input.value),
    examples: examplesOnly,
  };
  renderedFilters = filters;
  const query = filterQuery(filters);
  const queryText = filters.q.trim();
  const facetsWithoutType = { ...filters, type: "" };
  const facetsWithoutTopics = { ...facetsWithoutType, tags: [] };
  const candidates = cards.filter(({ data }) => matchesFacets(data, facetsWithoutTopics));
  const ranked = rank(queryText, candidates);
  const matchingTopics = filters.tags.length
    ? ranked.filter(({ data }) => matchesFacets(data, facetsWithoutType))
    : ranked;
  const results = matchingTopics.filter(({ data }) => !filters.type || data.type === filters.type);
  const visible = new Set(results);
  firstResult = results[0]?.link;
  const visibleCount = results.length;
  updateResultsShare?.(query, visibleCount);

  for (const card of cards) {
    card.element.hidden = !visible.has(card);
    for (const { link, url } of card.links) {
      link.setAttribute("href", url.pathname + filterQuery(filters, url.search) + url.hash);
    }
  }

  // Put the rank order in the DOM, so keyboard and screen-reader order match the list.
  let next = register.firstElementChild;
  for (const { element } of results) {
    if (element === next) next = next.nextElementSibling;
    else register.insertBefore(element, next);
  }

  for (const button of typeChoices) {
    const type = button.dataset.typeChoice;
    button.setAttribute("aria-pressed", String(type === filters.type));
    const total = button.querySelector(".type-total");
    if (total) {
      const available = matchingTopics.filter(({ data }) => data.type === type).length;
      total.textContent = available;
      button.querySelector(".type-count").textContent = projectCount(available);
    }
  }

  examplesToggle?.setAttribute("aria-pressed", String(examplesOnly));
  updateTopicCounts(topicOptions, ranked, filters.type);
  updateActiveFacets(topics);
  clearSearch.hidden = !q.value;
  const message = !query
    ? count
    : visibleCount
      ? `${visibleCount} of ${count}`
      : "No matching projects";
  if (resultLine.textContent.trim() !== message) resultLine.textContent = message;
  if (filterPanelCount.textContent !== message) filterPanelCount.textContent = message;
  viewResults.textContent = visibleCount
    ? `Show ${projectCount(visibleCount)}`
    : "Back to catalogue";
  const hasFacets = Boolean(filters.type || filters.dept || filters.tags.length || filters.examples);
  clearSheetFilters.disabled = !hasFacets;
  empty.hidden = visibleCount !== 0 || !query;
  if (!empty.hidden) {
    const matchesWithoutFacets = hasFacets && queryText && rank(queryText, cards).length > 0;
    const matchesWithoutSearch =
      queryText && candidates.some(({ data }) => matchesFacets(data, filters));
    emptyRecovery = matchesWithoutFacets ? "facets" : matchesWithoutSearch ? "search" : null;
    recoverEmpty.hidden = !emptyRecovery;
    if (emptyRecovery === "facets") {
      recoverEmpty.textContent = "Clear filters and keep search";
      emptyHelp.textContent = "Some projects match your search outside these filters.";
    } else if (emptyRecovery === "search") {
      recoverEmpty.textContent = "Clear search and keep filters";
      emptyHelp.textContent = "Your filters have projects, but none match these search words.";
    } else {
      emptyHelp.textContent =
        hasFacets && !queryText ? "Try fewer filters or show all projects." : defaultEmptyHelp;
    }
  }
  if (syncUrl) updateUrl(filters, deferUrl);
}

function resetFacets() {
  topicSearch.value = "";
  restoreFilters({ q: q.value, type: "", dept: "", tags: [], examples: false });
  filterTopics();
  apply();
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  apply();
  if (!q.value.trim()) return;
  if (firstResult) firstResult.focus();
  else {
    resultsHeading.focus({ preventScroll: true });
    resultsHeading.scrollIntoView();
  }
});
q.addEventListener("input", (event) => {
  if (!event.isComposing) apply({ deferUrl: true });
});
q.addEventListener("compositionend", () => apply({ deferUrl: true }));
q.addEventListener("change", () => apply());
q.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && q.value && !event.isComposing) {
    event.preventDefault();
    clearSearch.click();
  }
});
clearSearch.addEventListener("click", () => {
  q.value = "";
  q.focus();
  apply();
});

filterControls.addEventListener("change", (event) => {
  if (event.target === dept || event.target.name === "tags") {
    syncEditedFacetOptions();
    apply();
  }
});
filterControls.addEventListener("click", (event) => {
  const button = event.target.closest("[data-type-choice]");
  if (!button) return;
  selectedType = button.dataset.typeChoice;
  apply();
});
examplesToggle?.addEventListener("click", () => {
  examplesOnly = !examplesOnly;
  apply();
});
clearFilters.addEventListener("click", () => {
  resetFacets();
  (trigger.hidden ? resultsHeading : trigger).focus();
});
recoverEmpty.addEventListener("click", () => {
  if (emptyRecovery === "facets") resetFacets();
  else if (emptyRecovery === "search") {
    q.value = "";
    apply();
  }
  resultsHeading.focus();
});
resetCatalogue.addEventListener("click", () => {
  q.value = "";
  resetFacets();
  resultsHeading.focus();
});

restoreFilters(readFilters(location.search));
apply();
searchForm.hidden = false;
filterControls.hidden = false;
updateFacetPager();
// Font metrics can change which chips fit after the initial layout.
document.fonts.ready.then(updateFacetPager);

if (initialReturn || initialResults) {
  const item = initialReturn?.item;
  const link = item?.hidden ? null : item?.querySelector("[data-catalogue-link]");
  const destination = link ?? resultsHeading;
  // The browser handles the fragment after load. Do not interrupt a visitor who already moved focus.
  const focusReturned = () =>
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (
        active === document.body ||
        active === item ||
        (initialResults && active === resultsHeading)
      ) {
        destination.focus();
        if (initialResults) destination.scrollIntoView();
      }
    });
  if (document.readyState === "complete") focusReturned();
  else addEventListener("load", focusReturned, { once: true });
}

const inline = document.getElementById("filter-inline");
const panel = document.getElementById("filter-options");
const panelTitle = document.getElementById("filter-title");
const dialog = document.getElementById("filter-dialog");
const mobile = matchMedia("(max-width: 40rem)");
const closeButton = document.getElementById("close-filter-dialog");
const topicSearch = document.getElementById("topic-search");
const clearTopicSearch = document.getElementById("clear-topic-search");
const topicSelectionNote = document.getElementById("topic-selection-note");
const topicEmpty = document.getElementById("topic-empty");
const topicSearchStatus = document.getElementById("topic-search-status");

function filterTopics() {
  clearTopicSearch.hidden = !topicSearch.value;
  const words = searchWords(topicSearch.value).split(" ").filter(Boolean);
  let matched = 0;
  let retained = 0;
  for (const input of topicInputs()) {
    const option = input.labels[0];
    const label = searchWords(labelFor(input));
    const searchable = `${label} ${searchWords(input.value)}`;
    const compact = label.replaceAll(" ", "");
    const matches = words.every((word) => searchable.includes(word) || compact.includes(word));
    const hadFocus = document.activeElement === input;
    option.toggleAttribute("data-topic-match", matches);
    option.hidden = !matches && !input.checked;
    if (option.hidden && hadFocus) topicSearch.focus();
    if (matches) matched++;
    else if (input.checked) retained++;
  }
  topicEmpty.hidden = matched !== 0;
  topicSelectionNote.hidden = retained === 0;
  const selectionStatus = retained ? `. ${retained} selected outside the search.` : "";
  const message = words.length
    ? `${matched} matching ${matched === 1 ? "topic" : "topics"}${selectionStatus}`
    : "";
  if (topicSearchStatus.textContent !== message) topicSearchStatus.textContent = message;
}

function closePanel(focus) {
  if (dialog.open) dialog.close();
  panel.hidden = true;
  trigger.setAttribute("aria-expanded", "false");
  topicSearch.value = "";
  filterTopics();
  focus?.focus();
}

function syncFilterTrigger() {
  const modal = mobile.matches && typeof dialog.showModal === "function";
  trigger.setAttribute("aria-controls", modal ? dialog.id : panel.id);
  if (modal) trigger.setAttribute("aria-haspopup", "dialog");
  else trigger.removeAttribute("aria-haspopup");
  return modal;
}

function openPanel(focus = panelTitle) {
  const modal = syncFilterTrigger();
  if (!modal && dialog.open) dialog.close();
  filterPanelCount.setAttribute("aria-live", modal ? "polite" : "off");
  const container = modal ? dialog : inline;
  if (panel.parentElement !== container) container.append(panel);
  panel.hidden = false;
  trigger.setAttribute("aria-expanded", "true");
  if (modal && !dialog.open) dialog.showModal();
  focus.focus();
  if (document.activeElement !== focus) panelTitle.focus();
}

trigger.addEventListener("click", () => {
  if (panel.hidden) openPanel();
  else closePanel(trigger);
});
syncFilterTrigger();
mobile.addEventListener("change", () => {
  if (panel.hidden) syncFilterTrigger();
  else {
    const focused = document.activeElement;
    openPanel(panel.contains(focused) ? focused : panelTitle);
  }
});
dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePanel(trigger);
});
closeButton.addEventListener("click", () => closePanel(trigger));
viewResults.addEventListener("click", () => closePanel(resultsHeading));
clearSheetFilters.addEventListener("click", () => {
  resetFacets();
  if (trigger.hidden) closePanel(resultsHeading);
  else panelTitle.focus();
});
panel.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !event.isComposing) {
    event.preventDefault();
    closePanel(trigger);
  }
});
filterTopics();
topicSearch.addEventListener("input", filterTopics);
clearTopicSearch.addEventListener("click", () => {
  topicSearch.value = "";
  topicSearch.focus();
  filterTopics();
});
topicSearch.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    topicList.querySelector("label[data-topic-match] input")?.focus();
  }
});

function filtersKey(filters) {
  return filterQuery({ ...filters, tags: [...new Set(filters.tags)].sort() });
}

let traversalFocus;
document.getElementById("projects").addEventListener("focusout", (event) => {
  // A fragment traversal can blur the old control before popstate runs.
  if (!event.relatedTarget && filtersKey(readFilters(location.search)) !== filtersKey(renderedFilters)) {
    traversalFocus = { element: event.target, url: location.href };
  }
});

addEventListener("popstate", () => {
  clearTimeout(pendingUrlUpdate);
  const blurred = traversalFocus?.url === location.href ? traversalFocus.element : undefined;
  traversalFocus = undefined;
  const filters = readFilters(location.search);
  if (filtersKey(filters) === filtersKey(renderedFilters)) return;
  const focused = document.activeElement === document.body && blurred ? blurred : document.activeElement;
  const chipIndex = [...activeFacets.children].indexOf(focused);
  const focusedResult = focused?.closest("[data-search-record]");
  restoreFilters(filters);
  filterTopics();
  restorePanelFocus(focused);
  apply({ syncUrl: false });

  if (focusedResult?.hidden) resultsHeading.focus();
  else if (focusedResult && focused !== document.activeElement) focused.focus();
  else if (focused === clearSearch && clearSearch.hidden) q.focus();
  else if (focused === clearSheetFilters && clearSheetFilters.disabled) panelTitle.focus();
  else if (focused === pageFacets && pageFacets.hidden || focused === clearFilters && activeActions.hidden) {
    focusNextFacet(0);
  } else if (focused?.closest("#results-share, #empty") && focused.closest("[hidden]")) {
    resultsHeading.focus();
  } else if (focused === blurred && focused.isConnected && !focused.closest("[hidden]")) {
    focused.focus();
  }

  if (chipIndex < 0 || focused.isConnected) return;
  const { facetKind, facetValue } = focused.dataset;
  const surviving = [...activeFacets.children].find(
    (chip) => chip.dataset.facetKind === facetKind && chip.dataset.facetValue === facetValue,
  );
  if (surviving) surviving.focus();
  else focusNextFacet(chipIndex, facetKind);
});
