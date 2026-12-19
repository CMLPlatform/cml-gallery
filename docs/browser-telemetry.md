# Enable browser telemetry

The shared layout loads real user monitoring (RUM) only when `PUBLIC_RUM_ENDPOINT` is set at build time.
An unset value produces no telemetry script or requests.

The script measures two Core Web Vitals and catches errors.

- **Largest Contentful Paint (LCP)** is the time until the largest text block or
  image in view has rendered. The script sends the final value at the first
  interaction, or when the page is hidden.
- **Cumulative Layout Shift (CLS)** scores how much content moves unexpectedly
  while the page loads and is used. The script groups shifts into sessions that
  end at a gap of one second or a span of five seconds, and reports the largest
  session.
  - The first time the page is hidden, it sends CLS, even when the score is zero.
  - Each later hide sends a new value only when that maximum went up. These are
    updates to one visit, not separate observations.
  - Showing the page again keeps the maximum.
  - A browser that cannot observe layout shifts sends no CLS at all.
- **Errors:** uncaught JavaScript errors and unhandled promise rejections.

It sends logs in the OpenTelemetry (OTLP) format, labelled `project=cml-gallery`,
`service.name=cml-gallery` and `env=prod`.
Its source follows CMLPlatform/monitoring's `templates/web/rum.html`.
The measurement rules follow the [LCP](https://web.dev/articles/lcp) and
[CLS](https://web.dev/articles/cls) definitions. Visits restored from the
back/forward cache, prerendered activation and iframe content are not measured.

## What a record contains

Each record that [`src/scripts/rum.js`](../src/scripts/rum.js) sends holds:

- the browser's user agent string;
- the page's origin and path, without the query string or fragment;
- a timestamp;
- for LCP, the time in milliseconds and the tag name of the element, such as `IMG`;
- for CLS, the score, rounded to three decimals;
- for an uncaught error, the script's origin and path, and the line and column;
- for an unhandled rejection, only that one happened;
- the fixed labels above, plus SDK labels (`telemetry.sdk.name=cml-rum`,
  `telemetry.sdk.language=web-js`) and the scope `cml-rum` version `1.0.0`;
- a severity: `ERROR` for an error or rejection, `INFO` for a measurement;
- a fixed message per kind, such as `WebVital: LCP` or `Unhandled JavaScript error`.

A record holds no text from the error itself, and no stack trace, cookie,
visitor identifier or IP address field. The proxy still sees the visitor's IP address on each
request, as any web server does.

## Before enabling it

Agree the rollout and data collection with the gallery maintainers first,
using the list above. Page and script URLs exclude credentials, query strings
and fragments. Review URL paths before
enabling collection; an application can put private values in a path.
Requests omit browser credentials and the Referer header.

GitHub Pages cannot keep collector credentials secret. Provision an HTTPS proxy
that accepts `POST /v1/logs` and injects the collector bearer token on the server.
Restrict browser origins to `https://cmlplatform.github.io`, bound request sizes
and rates, and validate or overwrite the project, service and environment labels.
CORS alone does not stop scripts outside a browser from submitting fabricated logs.
Do not expose an unrestricted relay to the collector.

`PUBLIC_RUM_ENDPOINT` is the proxy base URL, without `/v1/logs`, credentials,
query parameters or a fragment. It is public configuration, never a token.
The gallery does not send an Authorization header.

## Build and verify

1. After the proxy is ready, set the GitHub repository variable
   `PUBLIC_RUM_ENDPOINT` to its HTTPS base URL. The Pages build reads that value.
   For a local build, use `PUBLIC_RUM_ENDPOINT=https://rum.example.org node_modules/.bin/astro build`
   with your real proxy URL.
2. Open the deployed gallery. In the browser Network panel, confirm a request to
   `/v1/logs` succeeds and has no Authorization header. Interact with the page or
   hide it to export LCP. CLS is exported on first hide, then when its maximum increases.
3. Trigger a controlled error in the browser console:
   `setTimeout(() => { throw new Error('Controlled RUM check'); }, 0)`.
   In Grafana Explore, select Loki and query
   `{project="cml-gallery", env="prod"}`. Confirm `Unhandled JavaScript error` and
   `WebVital: LCP` appear with `service_name=cml-gallery`.
4. Verify the monitoring hub's existing blackbox target
   `https://cmlplatform.github.io/cml-gallery/` has `probe_success=1`.
   Browser logs do not supply the HTTP request metrics used by Service Health.
   Use the probe for uptime and Loki for browser vitals and errors.

Visitor traffic is intermittent. Do not apply the backend telemetry silence alert
to RUM without a continuous heartbeat source.

To disable collection, unset `PUBLIC_RUM_ENDPOINT` and rebuild the site.
