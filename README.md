# DMRC Network Explorer

An interactive map of the entire Delhi Metro network: all 12 lines, in their official colours, with route-finding between any two stations.

**[Live demo ↗](https://delhi-metro-network-explorer.aaynnh.chatgpt.site)**

## What it does

- Draws the full network as a fixed schematic map in SVG, with every station placed on a grid
- Detects interchange stations automatically
- Finds a route between any two stations, counts the transfers and animates the path
- Search with autocomplete that flies the map to a station
- Smooth zoom, drag-to-pan, pinch-zoom on touch screens and release inertia
- Hover tooltips, click-to-pin station details and per-line show/hide toggles
- Works on desktop and mobile

## Built with

React · TypeScript · SVG · Framer Motion · Tailwind CSS · Vite

## Run it locally

```bash
npm install
npm run dev
```

All network data lives in `src/data/dmrcData.ts`. Each station has explicit `x` and `y` coordinates on a 1600 × 1050 schematic canvas, so the layout is easy to edit.

---
Built by [Aaynn Kaul](https://github.com/aaynnh)
