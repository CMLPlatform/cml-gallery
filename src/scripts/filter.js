import { filterQuery, matchesFacets, readFilters } from "../lib/filter.ts";
import { createSearch, searchWords } from "../lib/search.ts";

const searchForm = document.getElementById("catalogue-search");
const filterControls = document.getElementById("project-filters");
const q = searchForm.elements.namedItem("q");
const dept = filterControls.querySelector("select[name=dept]");
const typeChoices = [...filterControls.querySelectorAll("[data-type-choice]")];
const trigger = document.getElementById("filter-trigger");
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
    data: { department, type, tags: tags.split("|").filter(Boolean) },
  };
});

const rank = createSearch(cards);
const unlistedTopics = new Map();
let unlistedDepartment;
const topicInputs = () => [...topicList.querySelectorAll("input")];
const labelFor = (input) => input.labels[0].textContent.trim();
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

function restoreFilters(filters) {
  q.value = filters.q;
  selectedType = filters.type;
  if (unlistedDepartment && unlistedDepartment.value !== filters.dept) {
    unlistedDepartment.remove();
    unlistedDepartment = undefined;
  }
  if (filters.dept && ![...dept.options].some(({ value }) => value === filters.dept)) {
    unlistedDepartment = new Option(`${filters.dept} (no projects)`, filters.dept);
    dept.add(unlistedDepartment);
  }
  dept.value = filters.dept;
  deptLabel.hidden = deptIsOptional && !filters.dept;

  const tags = new Set(filters.tags);
  for (const [value, label] of unlistedTopics) {
    if (tags.has(value)) continue;
    label.remove();
    unlistedTopics.delete(value);
  }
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
    text.textContent = `${value.replaceAll("-", " ")} (no projects)`;
    label.append(input, text);
    unlistedTopics.set(value, label);
    topicList.append(label);
  }
  topicsField.hidden = topicsAreOptional && tags.size === 0;
  trigger.hidden = deptLabel.hidden && topicsField.hidden;
}

function updateActiveFacets(topics) {
  const facets = [
    ...(selectedType
      ? [
          {
            kind: "project type",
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
            label: dept.selectedOptions[0].text,
            unlisted: dept.value === unlistedDepartment?.value,
          },
        ]
      : []),
    ...topics.map((input) => ({
      input,
      kind: "topic",
      label: labelFor(input),
      unlisted: unlistedTopics.has(input.value),
    })),
  ];
  const key = JSON.stringify(facets.map(({ kind, label, unlisted }) => [kind, label, unlisted]));
  const changed = activeKey !== key;
  if (changed) {
    activeKey = key;
    activeFacets.replaceChildren(
      ...facets.map(({ input, kind, label, unlisted }, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "active-filter";
        button.toggleAttribute("data-unlisted", unlisted);
        const chipLabel = unlisted ? `Unlisted: ${label}` : label;
        button.setAttribute("aria-label", `Remove ${kind}: ${chipLabel}`);
        button.title = `Remove ${kind}: ${chipLabel}`;
        const text = document.createElement("span");
        text.textContent = chipLabel;
        button.append(text);
        button.addEventListener("click", () => {
          if (!input) selectedType = "";
          else if (input === dept) dept.value = "";
          else {
            input.checked = false;
            filterTopics();
          }
          apply();
          const next = activeFacets.children[Math.min(index, activeFacets.children.length - 1)];
          (next ?? (trigger.hidden ? resultsHeading : trigger)).focus();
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

function apply({ deferUrl = false, syncUrl = true } = {}) {
  const topics = topicInputs().filter((checkbox) => checkbox.checked);
  const filters = {
    q: q.value,
    dept: dept.value,
    type: selectedType,
    tags: topics.map((input) => input.value),
  };
  renderedFilters = filters;
  const query = filterQuery(filters);
  const queryText = filters.q.trim();
  const candidates = cards.filter(({ data }) => matchesFacets(data, { ...filters, type: "" }));
  const ranked = rank(queryText, candidates);
  const results = ranked.filter(({ data }) => !filters.type || data.type === filters.type);
  const visible = new Set(results);
  firstResult = results[0]?.link;
  const visibleCount = results.length;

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
      const available = ranked.filter(({ data }) => data.type === type).length;
      total.textContent = available;
      button.setAttribute("aria-description", projectCount(available));
    }
  }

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
  empty.hidden = visibleCount !== 0 || !query;
  if (!empty.hidden) {
    const hasFacets = Boolean(filters.type || filters.dept || filters.tags.length);
    const matchesWithoutFacets = hasFacets && queryText && rank(queryText, cards).length > 0;
    const matchesWithoutSearch =
      queryText && candidates.some(({ data }) => !filters.type || data.type === filters.type);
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
  restoreFilters({ q: q.value, type: "", dept: "", tags: [] });
  filterTopics();
  apply();
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  apply();
  if (q.value.trim()) firstResult?.focus();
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
    apply();
    if (event.target.name === "tags") filterTopics();
  }
});
filterControls.addEventListener("click", (event) => {
  const button = event.target.closest("[data-type-choice]");
  if (!button) return;
  selectedType = button.dataset.typeChoice;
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

function openPanel() {
  const modal = mobile.matches && typeof dialog.showModal === "function";
  filterPanelCount.setAttribute("aria-live", modal ? "polite" : "off");
  (modal ? dialog : inline).append(panel);
  panel.hidden = false;
  trigger.setAttribute("aria-expanded", "true");
  if (modal) dialog.showModal();
  panelTitle.focus();
}

trigger.addEventListener("click", () => {
  if (panel.hidden) openPanel();
  else closePanel(trigger);
});
function syncFilterTrigger() {
  if (mobile.matches && typeof dialog.showModal === "function") {
    trigger.setAttribute("aria-haspopup", "dialog");
  } else {
    trigger.removeAttribute("aria-haspopup");
  }
}

syncFilterTrigger();
mobile.addEventListener("change", () => {
  syncFilterTrigger();
  if (!panel.hidden) closePanel(trigger);
});
dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePanel(trigger);
});
closeButton.addEventListener("click", () => closePanel(trigger));
viewResults.addEventListener("click", () => closePanel(resultsHeading));
document.getElementById("clear-sheet-filters").addEventListener("click", () => {
  resetFacets();
  if (trigger.hidden) closePanel(resultsHeading);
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

addEventListener("popstate", () => {
  clearTimeout(pendingUrlUpdate);
  const filters = readFilters(location.search);
  if (filtersKey(filters) === filtersKey(renderedFilters)) return;
  restoreFilters(filters);
  filterTopics();
  apply({ syncUrl: false });
});
