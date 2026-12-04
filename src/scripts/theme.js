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
  root.dataset.themeScript = "";
  document.addEventListener("DOMContentLoaded", () => {
    const control = document.querySelector("#site-theme");
    if (!control) return;
    const announcement = document.querySelector("[data-theme-announcement]");
    const order = ["system", "light", "dark"];
    const names = { system: "System", light: "Light", dark: "Dark" };
    const mode = () => root.dataset.theme ?? "system";
    const next = () => order[(order.indexOf(mode()) + 1) % order.length];
    const sync = () => {
      const current = mode();
      const label = `Theme: ${names[current]}. Switch to ${names[next()]}.`;
      control.dataset.preference = current;
      control.setAttribute("aria-label", label);
      control.title = label;
    };

    sync();
    control.addEventListener("click", () => {
      const preference = next();
      apply(preference);
      sync();
      if (announcement) announcement.textContent = `Theme set to ${names[preference]}.`;
      try {
        if (preference === "system") localStorage.removeItem(key);
        else localStorage.setItem(key, preference);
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
    window.addEventListener("storage", (event) => {
      if (event.key === key || event.key === null) {
        restore();
        sync();
      }
    });
    control.hidden = false;
  });
}
