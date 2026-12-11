---
name: monitoring
summary: Find errors and slow requests across CML research software in one place.
authors:
  - Simon van Lierde
department: Industrial Ecology
type: software
tags:
  - observability
  - opentelemetry
  - research-infrastructure
  - grafana
license: MIT
links:
  repo: https://github.com/CMLPlatform/monitoring
---

Projects send logs, traces and metrics to a shared host using the OpenTelemetry Protocol (OTLP). In Grafana, teams can see what happened, follow requests through their software and track measurements over time.

The host runs Grafana, Loki, Tempo, Prometheus and an OpenTelemetry Collector. To try the setup locally, run `just demo`. It starts the stack and a small FastAPI service that sends telemetry while under constant load.
