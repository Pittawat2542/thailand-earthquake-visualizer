# Thailand Earthquake Visualizer (ระบบติดตามแผ่นดินไหว)

An interactive seismic observatory dashboard and timeline visualization for earthquake data from Thailand and surrounding regions. Data is sourced from the Thai Meteorological Department (TMD).

![Thailand Earthquake Visualizer](public/img/og-image.png)

## Key Features

- **Interactive Seismic Map**: Built with Leaflet and high-performance Canvas rendering for 60fps pan and zoom, colored by Richter magnitude with concentric epicenter ripple highlights and one-click "Fit all" bounds framing.
- **D3.js Earthquake Timeline**: Smooth pan and zoom with magnitude severity threshold guides (`M3`–`M6`), a live vertical selection crosshair, DOM recycling, and singleton tooltips.
- **Seismic Event Feed**: Sortable (`Newest` / `Strongest`) interactive event list synchronized with the map, timeline, and inspector, plus keyboard navigation (`/` to search, `ArrowUp`/`ArrowDown` to step between events, `Esc` to clear).
- **Earthquake Inspector**: Visual segmented Focal Depth Gauge, Richter magnitude dial, copyable coordinates with toast feedback, Google Maps and official TMD report links, and bilingual safety guidance.
- **Theme Modes**: Seamless Dark Mode and Light Mode switching with matched OpenStreetMap styling and dynamic browser theme-color integration.
- **Comprehensive Filtering**:
  - Quick Date Presets (`24H`, `7D`, `30D`, `All Time`, plus custom date ranges).
  - Dynamic Region & Location filtering.
  - Minimum Magnitude selector (`M2.0+` through `M7.0+`).
  - Free-text search by location name or description.
  - Interactive Richter Scale Legend Bar with live event counts per severity tier.
- **Bilingual**: Full English and Thai language support with instant switching.
- **Offline & Cache-First Resilience**: Data loads instantly from cached JSON and `localStorage` with an explicit offline-cache indicator when falling back to cached records.
- **Deep-linking**: Filter states serialize to URL query parameters (`?minMag=4&preset=7d&loc=myanmar`) for bookmarking and sharing.

## Architecture

The project is structured into zero-build modular ES modules:

```
├── index.html                     # Semantic dashboard markup & metadata
├── style.css                      # Layered CSS design system (Dark & Light tokens)
├── script.js                      # Backward-compatible entrypoint
├── js/
│   ├── app.js                     # Main application controller & keyboard shortcuts
│   ├── store.js                   # Centralized state store & URL deep-link serializer
│   ├── i18n.js                    # Translation lookup & DOM localization helper
│   ├── constants.js               # Localization dictionaries, severity levels, map configs
│   ├── data-service.js            # Fetching, caching, filtering, & statistical analysis
│   ├── stats-view.js              # Summary KPI cards & quick-inspect triggers
│   ├── filter-bar.js              # Filter controls & interactive Richter legend sync
│   ├── map-view.js                # Leaflet map management (Canvas renderer & ripples)
│   ├── timeline-view.js           # D3 timeline visualization (crosshair, guides, tooltip)
│   ├── details-view.js            # Earthquake Inspector card & focal depth gauge
│   ├── event-list-view.js         # Sortable Seismic Event Feed
│   └── utils.js                   # Timezone, formatting, sanitization, & math helpers
├── data/
│   ├── earthquakes.json           # Cached JSON earthquake data
│   ├── earthquakes.csv            # CSV export of earthquakes
│   └── last-update.json           # Ingestion status and timestamp
├── scripts/
│   └── fetch-earthquake-data.js   # Automated TMD scraper (ES module)
└── tests/
    ├── data-service.test.js       # Unit tests for filtering, severity counts & stats
    ├── fetch-script.test.js       # Unit tests for TMD HTML parser & CSV generator
    ├── store.test.js              # Unit tests for AppStore & URL deep-linking
    └── utils.test.js              # Unit tests for sanitization, timezone & math
```

## Local Development

1. Install dependencies (Node.js `>=22.22.2`):
   ```bash
   npm install
   ```

2. Start a local server (to load JSON and ES modules):
   ```bash
   npm start
   # or with Python:
   python3 -m http.server 8081
   ```

3. Open `http://localhost:8081` in your web browser.

## Running Tests

Run the automated test suite using Node's native test runner:

```bash
npm test
```

## Data Source

Earthquake data is sourced from the Thai Meteorological Department (TMD):
[https://earthquake.tmd.go.th/inside.html?ps=200](https://earthquake.tmd.go.th/inside.html?ps=200)

Automated updates run periodically via GitHub Actions (`.github/workflows/update-earthquake-data.yml`).

## License

This project is open source and available under the [MIT License](LICENSE).
