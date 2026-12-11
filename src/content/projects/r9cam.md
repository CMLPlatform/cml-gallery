---
name: r9cam
summary: Automate workbench photos during a teardown with a camera connected to a Raspberry Pi 4 or 5 and send them to R9lab.
authors:
  - Simon van Lierde
department: Industrial Ecology
type: software
tags:
  - raspberry-pi
  - image-capture
  - research-software
  - circular-economy
  - industrial-ecology
license: AGPL-3.0-or-later
links:
  repo: https://github.com/CMLPlatform/r9cam
  docs: https://docs.r9lab.io/user-guides/r9cam/
related:
  - r9lab
---

r9cam captures still images from a Raspberry Pi 5 or 4 with a Camera Module 3 or v2. It shows a live preview and records camera settings with each photo. Pair the camera with [R9lab](https://r9lab.io) to upload captures. If an upload fails, the Pi keeps the capture on disk and retries.

The device runs a FastAPI server with a local REST API for setup, diagnostics and integrations. It connects to R9lab through an outbound WebSocket relay and signs its own tokens.

The camera software is AGPL-3.0-or-later. The published API specification and the `r9cam-models` package are Apache-2.0.
