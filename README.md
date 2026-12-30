# Health Jarvis

**A local-first Mac dashboard for endurance training, strength and recovery.**

[**Try the interactive demo →**](https://eshan-bhimani.github.io/health-jarvis-info/demo.html) · [Product tour](https://eshan-bhimani.github.io/health-jarvis-info/) · [Sync engine](engine/fitbit.py) · [Tests](engine/test_transactions.py)

![Swift](https://img.shields.io/badge/Swift-WebKit-ef6444) ![Python](https://img.shields.io/badge/Python-stdlib-326d9c) ![SQLite](https://img.shields.io/badge/SQLite-local_storage-126482) ![JavaScript](https://img.shields.io/badge/JavaScript-SVG-137067)

[![Illustrated Mac preview of Health Jarvis with synthetic readings](assets/mac.svg)](https://eshan-bhimani.github.io/health-jarvis-info/demo.html)

I built Health Jarvis while balancing half-marathon training with lifting. I wanted to check weekly mileage, sleep and strength sessions together, even when my tracker was offline. The hardest part was keeping the history trustworthy when a download failed or a device skipped a day.

## Take a one-minute tour

1. [Open Today](https://eshan-bhimani.github.io/health-jarvis-info/demo.html#today). Select resting heart rate, then switch between 14 and 90 days.
2. [Review Training](https://eshan-bhimani.github.io/health-jarvis-info/demo.html#training). Find the longest run in the last eight weeks and open the workout.
3. [Explore Routes](https://eshan-bhimani.github.io/health-jarvis-info/demo.html#routes). Compare a pace-colored trace with its workout details.
4. [Change the plan](https://eshan-bhimani.github.io/health-jarvis-info/demo.html#plan). Toggle a training day, check the calendar, then reload to reset.

The public demo runs on 120 days of fictional readings. Every route is a [generated curve](assets/sample.js). No Google login, location permission or real health data is needed.

## Inside the Mac app

```mermaid
flowchart LR
  G[Google Health] -->|Read-only OAuth| P[Python importer]
  L[macOS launchd] -->|Login and hourly| P
  P -->|Records and cursor| S[(SQLite)]
  S --> H[Local Python server]
  H --> W[Swift and WebKit]
  W -->|Check-ins| J[Local journal]
  J --> H
```

| Design decision | Reason | Inspect |
| --- | --- | --- |
| Commit a page and its cursor together | A malformed record rolls the entire page back. A retry can start at the same cursor. | [Transaction tests](engine/test_transactions.py) |
| Key readings by source, type and ID | Replaying an overlapping page updates the existing record without inflating totals. | [SQLite schema and importer](engine/fitbit.py) |
| Assign sleep by local wake date | A night spanning midnight should appear on the day the person wakes up. | [Time and retry tests](engine/test_sync.py) |
| Draw traces in SVG | The route view can work without sending a path to a map tile provider. The tradeoff is no street labels. | [Dashboard renderer](assets/dashboard.js) |
| Keep the UI in a WebKit window | A single interface serves the Mac window and browser. The native window limits navigation to the local dashboard. | [Swift shell](mac/main.swift) |

## Run the showcase

From the repository root, with Python 3.9+ and Node.js 18+ installed, run the tests and start the static site.

```sh
python3 -m unittest discover -s engine -v
node tests/demo.js
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local tour](http://127.0.0.1:8080/). No package installation or API key is required. The JavaScript tests exercise rendering and interactions with a minimal DOM substitute. CI also runs real Chrome layout checks on both the tour and the seven demo screens. Download the dashboard-previews artifact from a successful run for synthetic screenshots.

## Scope and next steps

This repository contains the working web demo, an offline edition of the sync engine, its tests and the Swift window source. The personal installation also has a local server, account connection, background jobs and backup tools. Those components are outside this public edition. The Swift file alone requires the local server.

The demo uses precomputed sample scores. Changing the plan or journal does not recalculate historical readings. Readiness and muscle activity are illustrative fitness estimates. They have no clinical validation.

- [x] Run browser layout checks at compact and full desktop widths in [GitHub Actions](https://github.com/eshan-bhimani/health-jarvis-info/actions/workflows/checks.yml).
- [ ] Show which inputs contributed to each readiness estimate.
- [ ] Package a self-contained onboarding flow before broader distribution.

[Privacy](https://eshan-bhimani.github.io/health-jarvis-info/privacy.html) · [Terms](https://eshan-bhimani.github.io/health-jarvis-info/terms.html) · [Eshan Bhimani](https://github.com/eshan-bhimani)
