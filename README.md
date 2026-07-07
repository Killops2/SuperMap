# Strategic Map Studio

A private, local desktop GIS application for strategic mapping with satellite imagery, administrative boundary highlighting, and drawing tools for occupation zones and frontlines.

## Features

- **MapLibre GL JS** rendering with satellite imagery + vector labels overlay
- **PMTiles support** for offline vector basemaps
- **Smart hover highlighting** of administrative boundaries (country → region → city based on zoom)
- **Drawing tools**: Polygon, Line, Marker, Freehand brush
- **SQLite local storage** with geometry support
- **Undo/Redo** with event history
- **Export/Import**: PNG screenshots, GeoJSON backup
- **Clean UI** with Tailwind CSS + shadcn/ui inspired design
- **Command palette** (Ctrl+K) for quick actions

## Tech Stack

- **Desktop**: Electron + Vite + React + TypeScript
- **Map**: MapLibre GL JS + Mapbox GL Draw
- **Storage**: better-sqlite3 (SQLite in Electron main process)
- **State**: Zustand
- **Styling**: Tailwind CSS
- **Geometry**: Turf.js

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run electron:dev
```

### Build

```bash
# Build for production
npm run build
```

The packaged application will be in the `release/` folder.

## Usage

### Map Navigation

- **Pan**: Click and drag
- **Zoom**: Scroll wheel or +/- buttons
- **Rotate**: Right-click and drag (or Ctrl + drag)

### Drawing Tools

1. Select a drawing type from the dropdown (Occupation Zone, Frontline, etc.)
2. Select a faction (color preset)
3. Choose a tool:
   - **Polygon**: Click to add points, double-click to finish
   - **Line**: Click to add points, double-click to finish
   - **Marker**: Click to place
   - **Freehand**: Click and drag to draw freely

### Keyboard Shortcuts

- `Ctrl+K` - Open command palette
- `Ctrl+Z` - Undo
- `Ctrl+Shift+Z` - Redo
- `Escape` - Cancel current operation / Close dialogs

### Data Storage

All data is stored locally in your user data folder:
- Windows: `%APPDATA%/strategic-map-studio/`
- macOS: `~/Library/Application Support/strategic-map-studio/`
- Linux: `~/.config/strategic-map-studio/`

### Export/Import

- **Export PNG**: Saves current map view as an image
- **Export GeoJSON**: Exports all drawings to a GeoJSON file
- **Import GeoJSON**: Imports drawings from a GeoJSON file

## Configuration

### Online Imagery

By default, the app uses ESRI World Imagery (free tier). You can configure custom imagery sources in Settings:

1. Open Settings
2. Enter your tile URL (e.g., `https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key={key}`)
3. Enter your API key if required

### Offline Basemap (PMTiles)

For offline use with vector basemaps:

1. Download a PMTiles file (e.g., from [Protomaps](https://protomaps.com/))
2. In Settings, switch to "Offline" mode
3. Select your PMTiles file

## Project Structure

```
strategic-map-studio/
├── electron/
│   ├── main.ts              # Electron main process
│   ├── preload.ts           # Preload script (IPC bridge)
│   └── services/
│       ├── database.ts      # SQLite service
│       └── mapData.ts       # Drawing CRUD operations
├── src/
│   ├── components/
│   │   ├── Map/
│   │   │   ├── MapContainer.tsx
│   │   │   ├── mapStyles.ts
│   │   │   ├── drawingSetup.ts
│   │   │   └── hoverSetup.ts
│   │   ├── Panels/
│   │   │   ├── LeftPanel.tsx
│   │   │   ├── TopToolbar.tsx
│   │   │   ├── RightInspector.tsx
│   │   │   └── StatusBar.tsx
│   │   └── CommandPalette.tsx
│   ├── store/
│   │   ├── appStore.ts
│   │   ├── drawingStore.ts
│   │   └── mapStore.ts
│   ├── types/
│   │   └── index.ts
│   ├── lib/
│   │   └── utils.ts
│   ├── styles/
│   │   └── globals.css
│   ├── App.tsx
│   └── main.tsx
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

## TODO Roadmap v2

- [ ] Offline raster tile packages for specific regions
- [ ] Detailed boundary data for cities/settlements
- [ ] Timeline view with state replay
- [ ] Snapshot publishing (local HTML export)
- [ ] Measurement tools (distance, area)
- [ ] Custom icon markers
- [ ] Layer grouping and ordering
- [ ] Print layout composer
- [ ] Collaborative sync (optional, local network only)

## License

Private use only. Not for distribution.

## Acknowledgments

- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js)
- [PMTiles](https://github.com/protomaps/PMTiles)
- [Mapbox GL Draw](https://github.com/mapbox/mapbox-gl-draw)
- [Turf.js](https://github.com/Turfjs/turf)
- [ESRI World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)
