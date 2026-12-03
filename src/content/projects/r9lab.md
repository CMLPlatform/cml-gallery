---
name: R9lab
summary: Record what products are made of and how they come apart, for research into repair, reuse and recycling.
authors:
  - Simon van Lierde
department: Industrial Ecology
type: software
tags:
  - circular-economy
  - industrial-ecology
  - open-data
  - research-data
  - citizen-science
license: AGPL-3.0-or-later
doi: 10.5281/zenodo.16637742
links:
  repo: https://github.com/CMLPlatform/r9lab
  demo: https://r9lab.io
  docs: https://docs.r9lab.io
featured: true
---

Take a product apart and record its components in R9lab. In the collection app you can log materials, weight, dimensions and photos. You can also note how the product comes apart and whether its parts can be recycled or remanufactured. The plan is to release the records as a citable dataset under CC BY 4.0.

To automate photo capture, use [r9cam to pair a Raspberry Pi camera with R9lab](https://docs.r9lab.io/user-guides/r9cam/).

The project aims to turn the work repairers, refurbishers and recyclers already do into data for industrial ecology and circular economy research. That includes life cycle assessment and using computer vision to analyse images.

R9lab is open source. It uses FastAPI for the backend and Expo and React Native for the collection app. An Astro site explains the project and dataset, and a separate documentation site covers how to use it.
