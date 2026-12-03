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
    png = page.screenshot()
    browser.close()

# Record the local template in a standard PNG text chunk before IEND.
origin = b"Source\0Chromium rendering of docs/og-card/og-card.html and base.css"
chunk = b"tEXt" + origin
output.write_bytes(png[:-12] + pack(">I", len(origin)) + chunk + pack(">I", crc32(chunk)) + png[-12:])
