// The filter controller passes the rendered query, which can be ahead of the address bar.
export function shareResults() {
  const button = document.getElementById("copy-results");
  const status = document.getElementById("copy-results-status");
  const fallback = document.getElementById("open-results-link");
  const canCopy = typeof navigator.clipboard?.writeText === "function";

  const base = new URL(location.pathname, location.origin);
  base.hash = "catalogue-results-title";
  let address = "";
  let copyRequest = 0;

  if (canCopy) {
    button.addEventListener("click", async () => {
      const request = ++copyRequest;
      const current = address;
      status.textContent = "";
      fallback.hidden = true;
      try {
        await navigator.clipboard.writeText(current);
        if (request === copyRequest) status.textContent = "Results link copied.";
      } catch {
        if (request !== copyRequest) return;
        status.textContent = "Could not copy the results link.";
        fallback.href = current;
        fallback.hidden = false;
      }
    });
  }

  return (query, count) => {
    base.search = query;
    const next = query && count > 0 ? base.href : "";
    if (next === address) return;
    address = next;
    copyRequest++;
    button.hidden = !canCopy || !address;
    status.textContent = "";
    fallback.hidden = canCopy || !address;
    if (!fallback.hidden) fallback.href = address;
  };
}
