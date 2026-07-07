# Strategic Map Studio

Eine private, lokale Desktop-GIS-Anwendung für strategische Kartierung mit Satellitenbildern, Hervorhebung von Verwaltungsgrenzen und Zeichenwerkzeugen für Besatzungszonen und Frontlinien.

## Funktionen

- **MapLibre GL JS** Rendering mit Satellitenbildern + Vektor-Label-Overlay
- **PMTiles-Unterstützung** für Offline-Vektor-Basiskarten
- **Intelligente Hover-Hervorhebung** von Verwaltungsgrenzen (Land → Region → Stadt basierend auf Zoomstufe)
- **Zeichenwerkzeuge**: Polygon, Linie, Marker, Freihand-Pinsel
- **SQLite lokaler Speicher** mit Geometrie-Unterstützung
- **Rückgängig/Wiederholen** mit Ereignisverlauf
- **Export/Import**: PNG-Screenshots, GeoJSON-Backup
- **Saubere Benutzeroberfläche** mit Tailwind CSS + shadcn/ui inspiriertem Design
- **Befehlspalette** (Strg+K) für schnelle Aktionen
- **Nuklearsimulation** mit NUKEMAP-ähnlichen Explosionszonen
- **Kreiszonen** mit Sektor- und Länderfilter-Unterstützung
- **NATO-Militärsymbole** für taktische Markierungen

## Technologie-Stack

- **Desktop**: Electron + Vite + React + TypeScript
- **Karte**: MapLibre GL JS + Mapbox GL Draw
- **Speicher**: better-sqlite3 (SQLite im Electron-Hauptprozess)
- **Zustand**: Zustand (State Management)
- **Styling**: Tailwind CSS
- **Geometrie**: Turf.js
- **Militärsymbole**: milsymbol

## Erste Schritte

### Voraussetzungen

- Node.js 18+
- npm oder yarn

### Installation

```bash
# Abhängigkeiten installieren
npm install

# Entwicklungsserver starten
npm run dev
```

### Build

```bash
# Für Produktion bauen
npm run build
```

Die verpackte Anwendung befindet sich im Ordner `release/`.

## Verwendung

### Kartennavigation

- **Verschieben**: Klicken und ziehen
- **Zoomen**: Scrollrad oder +/- Tasten
- **Drehen**: Rechtsklick und ziehen (oder Strg + ziehen)

### Zeichenwerkzeuge

1. Wählen Sie einen Zeichnungstyp aus dem Dropdown (Besatzungszone, Frontlinie, etc.)
2. Wählen Sie eine Fraktion (Farbvoreinstellung)
3. Wählen Sie ein Werkzeug:
   - **Polygon**: Klicken um Punkte hinzuzufügen, Doppelklick zum Beenden
   - **Linie**: Klicken um Punkte hinzuzufügen, Doppelklick zum Beenden
   - **Marker**: Klicken zum Platzieren
   - **Freihand**: Klicken und ziehen zum freien Zeichnen
   - **Kreiszone**: Klicken für Mittelpunkt, ziehen für Radius

### Tastenkürzel

- `Strg+K` - Befehlspalette öffnen
- `Strg+Z` - Rückgängig
- `Strg+Umschalt+Z` - Wiederholen
- `Escape` - Aktuelle Operation abbrechen / Dialoge schließen

### Datenspeicherung

Alle Daten werden lokal in Ihrem Benutzerdatenordner gespeichert:
- Windows: `%APPDATA%/strategic-map-studio/`
- macOS: `~/Library/Application Support/strategic-map-studio/`
- Linux: `~/.config/strategic-map-studio/`

### Export/Import

- **PNG exportieren**: Speichert die aktuelle Kartenansicht als Bild
- **GeoJSON exportieren**: Exportiert alle Zeichnungen in eine GeoJSON-Datei
- **GeoJSON importieren**: Importiert Zeichnungen aus einer GeoJSON-Datei

## Konfiguration

### Online-Bilder

Standardmäßig verwendet die App ESRI World Imagery (kostenlose Stufe). Sie können benutzerdefinierte Bildquellen in den Einstellungen konfigurieren:

1. Einstellungen öffnen
2. Ihre Kachel-URL eingeben (z.B. `https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key={key}`)
3. Ihren API-Schlüssel eingeben, falls erforderlich

### Offline-Basiskarte (PMTiles)

Für die Offline-Nutzung mit Vektor-Basiskarten:

1. Eine PMTiles-Datei herunterladen (z.B. von [Protomaps](https://protomaps.com/))
2. In den Einstellungen auf "Offline"-Modus wechseln
3. Ihre PMTiles-Datei auswählen

## Projektstruktur

```
strategic-map-studio/
├── electron/
│   ├── main.js               # Electron-Hauptprozess
│   ├── preload.ts            # Preload-Skript (IPC-Brücke)
│   └── services/
│       ├── database.ts       # SQLite-Dienst
│       └── mapData.ts        # Zeichnungs-CRUD-Operationen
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
│   │   │   ├── NuclearSimPanel.tsx
│   │   │   ├── SectorZonePanel.tsx
│   │   │   ├── TerrainPanel.tsx
│   │   │   └── StatusBar.tsx
│   │   ├── CommandPalette.tsx
│   │   └── ExportDialog.tsx
│   ├── store/
│   │   ├── drawingStore.ts
│   │   ├── mapStore.ts
│   │   ├── nuclearSimStore.ts
│   │   └── sectorZoneStore.ts
│   ├── types/
│   │   └── index.ts
│   ├── lib/
│   │   ├── utils.ts
│   │   ├── sectorGeometry.ts
│   │   ├── sectorizedZone.ts
│   │   └── splineArrows.ts
│   ├── geometry/
│   │   └── GeometryEngine.ts
│   ├── styles/
│   │   └── globals.css
│   ├── App.tsx
│   └── main.tsx
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

## Zeichnungstypen

| Typ | Beschreibung |
|-----|-------------|
| Besatzungszone | Flächige Gebietsmarkierung |
| Frontlinie | Linienmarkierung für Fronten |
| Pufferzone | Übergangszone zwischen Gebieten |
| Marker | Punktmarkierung mit Symbol |
| Notiz | Textanmerkung auf der Karte |
| Freihand | Freie Strichzeichnung |
| Füllung | Flächenfüllung |
| Angriffspfeil | Taktischer Angriffspfeil |
| Rückzugspfeil | Taktischer Rückzugspfeil |
| Nuklearzone | Explosionsradien-Simulation |
| Kreiszone | Kreisförmige Zone mit Radius |

## Fraktionen

- 🔴 **Rote Kräfte** - Standardfarbe: Rot
- 🔵 **Blaue Kräfte** - Standardfarbe: Blau
- 🟢 **Grüne Kräfte** - Standardfarbe: Grün
- 🟡 **Gelbe Kräfte** - Standardfarbe: Gelb
- 🟣 **Violette Kräfte** - Standardfarbe: Violett
- ⚪ **Neutral** - Standardfarbe: Grau

## TODO Roadmap v2

- [ ] Offline-Rasterkachelpakete für bestimmte Regionen
- [ ] Detaillierte Grenzdaten für Städte/Siedlungen
- [ ] Zeitachsenansicht mit Zustandswiedergabe
- [ ] Snapshot-Veröffentlichung (lokaler HTML-Export)
- [ ] Messwerkzeuge (Entfernung, Fläche)
- [ ] Benutzerdefinierte Symbolmarker
- [ ] Ebenengruppierung und -reihenfolge
- [ ] Drucklayout-Komponist
- [ ] Kollaborative Synchronisierung (optional, nur lokales Netzwerk)

## Lizenz

Nur für private Nutzung. Nicht zur Verteilung bestimmt.

## Danksagungen

- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js)
- [PMTiles](https://github.com/protomaps/PMTiles)
- [Mapbox GL Draw](https://github.com/mapbox/mapbox-gl-draw)
- [Turf.js](https://github.com/Turfjs/turf)
- [milsymbol](https://github.com/spatialillusions/milsymbol)
- [ESRI World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)
