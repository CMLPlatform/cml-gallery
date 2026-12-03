{
  const key = "cml-gallery-theme";
  const root = document.documentElement;
  const apply = (theme) => {
    if (theme === "light" || theme === "dark") root.dataset.theme = theme;
    else delete root.dataset.theme;
  };
  const restore = () => {
    try {
      apply(localStorage.getItem(key));
    } catch {
      // Storage can be blocked even while the theme works for this page.
    }
  };

  // Apply the stored override in the head before the page can paint.
  restore();
  document.addEventListener("DOMContentLoaded", () => {
    const select = document.querySelector("#site-theme");
    const sync = () => {
      select.value = root.dataset.theme ?? "system";
    };
    sync();
    select.addEventListener("change", () => {
      apply(select.value);
      try {
        if (select.value === "system") localStorage.removeItem(key);
        else localStorage.setItem(key, select.value);
      } catch {
        // Keep the new setting for this page when storage is unavailable.
      }
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) {
        restore();
        sync();
      }
    });
    select.closest("label").hidden = false;
  });
}
