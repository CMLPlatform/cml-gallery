import { filterQuery, matchesFacets, readFilters } from "../lib/filter.ts";
import { createSearch } from "../lib/search.ts";

const searchForm = document.getElementById("catalogue-search");
const form = document.getElementById("project-filters");
const q = searchForm.elements.namedItem("q");
const dept = form.elements.namedItem("dept");
const typeFilter = form.elements.namedItem("type");
const typeChoices = [...form.querySelectorAll("[data-type-choice]")];
const trigger = document.getElementById("filter-trigger");
const activeFacets = document.getElementById("active-facets");
const activeActions = activeFacets.parentElement;
const pageFacets = document.getElementById("page-active-facets");

function updateFacetPager() {
  const available = activeFacets.clientWidth + pageFacets.offsetWidth;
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
addEventListener("resize", updateFacetPager);
const secondaryCount = document.getElementById("filter-count");
const secondaryCountDetail = document.getElementById("filter-count-detail");
const resultsHeading = document.getElementById("catalogue-results-title");
const resultLine = document.getElementById("result-line");
const empty = document.getElementById("empty");
const emptyHelp = empty.querySelector("p");
const defaultEmptyHelp = emptyHelp.textContent;
const resetEmptyFacets = document.getElementById("reset-empty-facets");
const resetCatalogue = document.getElementById("reset-catalogue");
const clearSearch = document.getElementById("clear-search");
const clearFilters = document.getElementById("clear-filters");
const inlineCount = document.getElementById("inline-filter-result-count");
const sheetCount = document.getElementById("filter-result-count");
const applySheet = document.getElementById("view-filter-results");
const topicsField = document.getElementById("project-topics");
const topicList = topicsField.querySelector(".topic-options");
const register = document.getElementById("project-register");

const cards = [...register.children].map((element) => {
  const { doi, search, searchAliases, searchDetails, department, type, tags } = element.dataset;
  const links = [...element.querySelectorAll("[data-catalogue-link]")].map((anchor) => ({
    link: anchor,
    url: new URL(anchor.href),
  }));
  const { link } = links[0];
  return {
    element,
    link,
    links,
    name: link.textContent.trim(),
    search,
    searchDetails,
    searchAliases: searchAliases ? JSON.parse(searchAliases) : undefined,
    doi,
    data: { department, type, tags: tags.split("|").filter(Boolean) },
  };
});

const rank = createSearch(cards);
const initial = readFilters(location.search);
const unlisted = [];
const topicInputs = () => [...topicList.querySelectorAll("input")];
const labelFor = (input) => input.labels[0].textContent.trim();
const projectCount = (n) => `${n} ${n === 1 ? "project" : "projects"}`;
const count = projectCount(cards.length);
const deptLabel = document.getElementById("department-filter");
const deptIsOptional = deptLabel.hidden;
const topicsAreOptional = topicsField.hidden;
const typeLabels = new Map(
  typeChoices.map((button) => [button.dataset.typeChoice, button.dataset.typeLabel]),
);
let firstResult;
let visibleCount;
let activeKey;

q.value = initial.q;
typeFilter.value = initial.type;
if (initial.dept && ![...dept.options].some(({ value }) => value === initial.dept)) {
  const option = new Option(`${initial.dept} (no projects)`, initial.dept);
  unlisted.push(option);
  dept.add(option);
}
dept.value = initial.dept;
deptLabel.hidden = deptIsOptional && !initial.dept;
for (const value of new Set(initial.tags)) {
  let input = topicInputs().find((field) => field.value === value);
  if (!input) {
    const label = document.createElement("label");
    input = document.createElement("input");
    input.type = "checkbox";
    input.name = "tags";
    input.value = value;
    const text = document.createElement("span");
    text.textContent = `${value.replaceAll("-", " ")} (no projects)`;
    label.append(input, text);
    unlisted.push(label);
    topicList.append(label);
  }
  input.checked = true;
}
topicsField.hidden = topicsAreOptional && initial.tags.length === 0;
trigger.hidden = deptLabel.hidden && topicsField.hidden;

function updateActiveFacets(topics) {
  const type = typeFilter.value;
  const facets = [
    ...(type
      ? [
          {
            input: typeFilter,
            kind: "project type",
            label: typeLabels.get(type) ?? `${type} (no projects)`,
          },
        ]
      : []),
    ...(dept.value
      ? [{ input: dept, kind: "department", label: dept.selectedOptions[0].text }]
      : []),
    ...topics.map((input) => ({ input, kind: "topic", label: labelFor(input) })),
  ];
  const key = JSON.stringify(facets.map(({ kind, label }) => [kind, label]));
  const changed = activeKey !== key;
  if (changed) {
    activeKey = key;
    activeFacets.replaceChildren(
      ...facets.map(({ input, kind, label }, index) => {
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
  return facets.length;
}

function apply() {
  const topics = topicInputs().filter((checkbox) => checkbox.checked);
  const filters = {
    q: q.value,
    dept: dept.value,
    type: typeFilter.value,
    tags: topics.map((input) => input.value),
  };
  const query = filterQuery(filters);
  const search = filterQuery(filters, location.search);
  const queryText = filters.q.trim();
  const candidates = cards.filter(({ data }) => matchesFacets(data, { ...filters, type: "" }));
  const ranked = rank(queryText, candidates);
  const results = ranked.filter(({ data }) => !filters.type || data.type === filters.type);
  const visible = new Set(results);
  firstResult = results[0]?.link;
  visibleCount = results.length;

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

  const anchor = document.getElementById(location.hash.slice(1));
  const hash = anchor?.parentElement === register && anchor.hidden
    ? "#catalogue-results-title"
    : location.hash;
  if (search !== location.search || hash !== location.hash) {
    history.replaceState(history.state, "", location.pathname + search + hash);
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

  const facetCount = updateActiveFacets(topics);
  clearSearch.hidden = !q.value;
  const message = !query
    ? count
    : visibleCount
      ? `${visibleCount} of ${count}`
      : "No matching projects";
  if (resultLine.textContent.trim() !== message) resultLine.textContent = message;
  if (inlineCount.textContent !== message) inlineCount.textContent = message;
  if (sheetCount.textContent !== message) sheetCount.textContent = message;
  applySheet.textContent = visibleCount ? `Show ${projectCount(visibleCount)}` : "Done";
  empty.hidden = visibleCount !== 0 || !query;
  if (!empty.hidden) {
    resetEmptyFacets.hidden = !facetCount || !queryText;
    emptyHelp.textContent = facetCount
      ? queryText
        ? "Clear filters to keep your search, or try different words."
        : "Try fewer filters or show all projects."
      : defaultEmptyHelp;
  }
}

function resetFacets() {
  const searchText = q.value;
  form.reset();
  typeFilter.value = "";
  dept.value = "";
  for (const input of topicInputs()) input.checked = false;
  for (const item of unlisted.splice(0)) item.remove();
  deptLabel.hidden = deptIsOptional;
  topicsField.hidden = topicsAreOptional;
  trigger.hidden = deptLabel.hidden && topicsField.hidden;
  q.value = searchText;
  filterTopics();
  apply();
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (q.value.trim()) firstResult?.focus();
});
q.addEventListener("input", (event) => {
  if (!event.isComposing) apply();
});
q.addEventListener("compositionend", apply);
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

form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("change", (event) => {
  if (event.target === dept || event.target.name === "tags") {
    apply();
    if (event.target.name === "tags") filterTopics();
  }
});
for (const button of typeChoices) {
  button.addEventListener("click", () => {
    typeFilter.value = button.dataset.typeChoice;
    apply();
  });
}
clearFilters.addEventListener("click", () => {
  resetFacets();
  (trigger.hidden ? resultsHeading : trigger).focus();
});
resetEmptyFacets.addEventListener("click", () => {
  resetFacets();
  (visibleCount ? resultsHeading : q).focus();
});
resetCatalogue.addEventListener("click", () => {
  q.value = "";
  resetFacets();
  resultsHeading.focus();
});

apply();
searchForm.hidden = false;
form.hidden = false;
updateFacetPager();
// Font metrics can change which chips fit after the initial layout.
document.fonts.ready.then(updateFacetPager);

if (location.hash.startsWith("#project-")) {
  const returned = document.getElementById(location.hash.slice(1));
  if (!returned || returned.parentElement === register) {
    const link = returned?.hidden ? null : returned?.querySelector("[data-catalogue-link]");
    const destination = link ?? resultsHeading;
    // The browser handles the fragment after load. Do not interrupt a visitor who already moved focus.
    const focusReturned = () =>
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || document.activeElement === returned)
          destination.focus();
      });
    if (document.readyState === "complete") focusReturned();
    else addEventListener("load", focusReturned, { once: true });
  }
}

const inline = document.getElementById("filter-inline");
const panel = document.getElementById("filter-options");
const panelTitle = document.getElementById("filter-title");
const dialog = document.getElementById("filter-dialog");
const mobile = matchMedia("(max-width: 40rem)");
const closeButton = document.getElementById("close-filter-dialog");
const topicSearch = document.getElementById("topic-search");
const topicSelectionNote = document.getElementById("topic-selection-note");
const topicEmpty = document.getElementById("topic-empty");
const topicSearchStatus = document.getElementById("topic-search-status");

const topicBreaks = /[\s–-]+/g;

function filterTopics() {
  const words = topicSearch.value.toLowerCase().trim().split(topicBreaks).filter(Boolean);
  let matched = 0;
  let retained = 0;
  for (const input of topicInputs()) {
    const option = input.labels[0];
    const label = labelFor(input).toLowerCase();
    const searchable = `${label} ${input.value}`;
    const compact = label.replaceAll(topicBreaks, "");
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
applySheet.addEventListener("click", () => closePanel(visibleCount ? resultsHeading : q));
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
topicSearch.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    topicList.querySelector("label[data-topic-match] input")?.focus();
  }
});
