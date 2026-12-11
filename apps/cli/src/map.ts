import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";
import { c } from "./colors";

type Ring = [number, number][];

const topology = land110 as unknown as Topology;
const collection = feature(topology, topology.objects.land) as unknown as { features?: { geometry: Geometry }[]; geometry?: Geometry };

interface Geometry {
  type: string;
  coordinates: unknown;
}

function rings(): Ring[] {
  const out: Ring[] = [];
  const visit = (geometry: Geometry | undefined) => {
    if (!geometry) return;
    if (geometry.type === "Polygon") for (const ring of geometry.coordinates as Ring[]) out.push(ring);
    if (geometry.type === "MultiPolygon") for (const polygon of geometry.coordinates as Ring[][]) for (const ring of polygon) out.push(ring);
  };
  if (collection.features) collection.features.forEach((f) => visit(f.geometry));
  else visit(collection.geometry);
  return out;
}

const LAND = rings();
const TOP = 84;
const BOTTOM = -58;
const BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

const cache = new Map<string, Uint8Array>();

function bitmap(cols: number, rows: number): Uint8Array {
  const key = `${cols}x${rows}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const width = cols * 2;
  const height = rows * 4;
  const grid = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const lat = TOP - ((y + 0.5) / height) * (TOP - BOTTOM);
    const crossings: number[] = [];
    for (const ring of LAND) {
      for (let i = 0; i < ring.length - 1; i++) {
        const [x1, y1] = ring[i];
        const [x2, y2] = ring[i + 1];
        if ((y1 <= lat && y2 > lat) || (y2 <= lat && y1 > lat)) crossings.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.floor(((crossings[i] + 180) / 360) * width));
      const to = Math.min(width - 1, Math.ceil(((crossings[i + 1] + 180) / 360) * width));
      for (let x = from; x <= to; x++) grid[y * width + x] = 1;
    }
  }
  cache.set(key, grid);
  return grid;
}

export interface MapMarker {
  lat: number;
  lng: number;
  label?: string;
}

export function renderMap(cols: number, rows: number, markers: MapMarker[] = []): string[] {
  const grid = bitmap(cols, rows);
  const width = cols * 2;
  const cells: string[][] = [];
  const pins = new Set<string>();
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let col = 0; col < cols; col++) {
      let code = 0;
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 2; dx++) if (grid[(r * 4 + dy) * width + col * 2 + dx]) code |= BITS[dy][dx];
      row.push(code ? String.fromCharCode(0x2800 + code) : " ");
    }
    cells.push(row);
  }
  markers.forEach((m, index) => {
    const col = Math.min(cols - 1, Math.max(0, Math.floor(((m.lng + 180) / 360) * cols)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(((TOP - m.lat) / (TOP - BOTTOM)) * rows)));
    cells[row][col] = markers.length > 1 && index < 9 ? String(index + 1) : "◉";
    pins.add(`${row}:${col}`);
  });
  return cells.map((row, r) => {
    let line = "";
    let plain = "";
    const flush = () => {
      if (plain) line += c.dim(plain);
      plain = "";
    };
    row.forEach((ch, col) => {
      if (pins.has(`${r}:${col}`)) {
        flush();
        line += c.bold(c.white(ch));
      } else plain += ch;
    });
    flush();
    return line;
  });
}
