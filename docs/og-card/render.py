"""Render the social preview and record its local source."""

import os
from pathlib import Path
from struct import pack
from zlib import crc32

from playwright.sync_api import sync_playwright

directory = Path(__file__).parent.resolve()
source = directory / "og-card.html"
output = directory.parent.parent / "public" / "og.png"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(
        viewport={"width": 1200, "height": 630},
        color_scheme="light",
        device_scale_factor=1,
    )
    page.goto(source.as_uri())
    page.evaluate("""async () => {
      await document.fonts.ready;
      if ([...document.fonts].some((font) => font.status !== "loaded")) {
        throw new Error("Social card fonts did not load. Run pnpm install first.");
      }
      await Promise.all([...document.images].map((image) => image.decode()));
    }""")
    page.evaluate("""() => {
      const square = { left: 285, top: 0, right: 915, bottom: 630 };
      const inset = { left: 60, top: 60, right: 1140, bottom: 570 };
      function check(selector, area) {
        const element = document.querySelector(selector);
        if (!element) throw new Error(`Missing social card element: ${selector}`);
        const { left, top, right, bottom } = element.getBoundingClientRect();
        if (left < area.left || top < area.top || right > area.right || bottom > area.bottom) {
          throw new Error(`Social card crop clips ${selector}.`);
        }
        return element;
      }

      check(".wordmark", square);
      check("main img", square);
      check(".cover", { ...square, left: square.left + 12, right: square.right - 12 });
      for (const selector of [".wordmark strong", ".wordmark span", "h1", ".summary", ".address", ".prototype"]) {
        const element = check(selector, inset);
        if (parseFloat(getComputedStyle(element).fontSize) < 36) {
          throw new Error(`Social card text is smaller than 36 px: ${selector}.`);
        }
      }
    }""")
    png = page.screenshot()
    browser.close()

# Record the local template in a standard PNG text chunk before IEND.
origin = b"Source\0Chromium rendering of docs/og-card/og-card.html and base.css"
chunk = b"tEXt" + origin
output.write_bytes(png[:-12] + pack(">I", len(origin)) + chunk + pack(">I", crc32(chunk)) + png[-12:])
