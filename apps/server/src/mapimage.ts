import { deflateSync } from "node:zlib";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";

type Ring = [number, number][];

const topology = land110 as unknown as Topology;
const collection = feature(topology, topology.objects.land) as unknown as { features?: { geometry: Geometry }[]; geometry?: Geometry };

interface Geometry {
  type: string;
  coordinates: unknown;
}

const RINGS: Ring[] = [];
{
  const visit = (geometry: Geometry | undefined) => {
    if (!geometry) return;
    if (geometry.type === "Polygon") for (const ring of geometry.coordinates as Ring[]) RINGS.push(ring);
    if (geometry.type === "MultiPolygon") for (const polygon of geometry.coordinates as Ring[][]) for (const ring of polygon) RINGS.push(ring);
  };
  if (collection.features) collection.features.forEach((f) => visit(f.geometry));
  else visit(collection.geometry);
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function png(width: number, height: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
}

const mix = (a: number[], b: number[], t: number): number[] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface MapPin {
  lat: number;
  lng: number;
}

export interface MapRequest {
  lat: number;
  lng: number;
  zoom: number;
  width: number;
  height: number;
  pins: MapPin[];
}

export function renderMapPng(req: MapRequest): Buffer {
  const { width, height } = req;
  const lonSpan = 360 / req.zoom;
  const latSpan = Math.min(180, (lonSpan * height) / width);
  const west = req.lng - lonSpan / 2;
  const north = req.lat + latSpan / 2;
  const land = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const lat = north - ((y + 0.5) / height) * latSpan;
    const crossings: number[] = [];
    for (const ring of RINGS) {
      for (let i = 0; i < ring.length - 1; i++) {
        const [x1, y1] = ring[i];
        const [x2, y2] = ring[i + 1];
        if ((y1 <= lat && y2 > lat) || (y2 <= lat && y1 > lat)) crossings.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    crossings.sort((a, b) => a - b);
    for (const shift of [-360, 0, 360]) {
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const from = Math.max(0, Math.floor(((crossings[i] + shift - west) / lonSpan) * width));
        const to = Math.min(width - 1, Math.ceil(((crossings[i + 1] + shift - west) / lonSpan) * width));
        for (let x = from; x <= to; x++) land[y * width + x] = 1;
      }
    }
  }
  const rgb = new Uint8Array(width * height * 3);
  const step = zoomStep(req.zoom);
  for (let y = 0; y < height; y++) {
    const lat = north - ((y + 0.5) / height) * latSpan;
    const polar = Math.abs(lat) > 66;
    const depth = Math.min(1, Math.abs(lat) / 90);
    for (let x = 0; x < width; x++) {
      const lng = west + ((x + 0.5) / width) * lonSpan;
      let color: number[];
      if (land[y * width + x]) {
        color = polar ? [244, 248, 252] : mix([88, 150, 72], [196, 170, 108], Math.max(0, 1 - Math.abs(Math.abs(lat) - 26) / 14) * 0.18);
      } else color = mix([30, 108, 186], [10, 52, 112], depth);
      const gx = ((lng % step) + step) % step;
      const gy = ((lat % step) + step) % step;
      const px = lonSpan / width;
      const py = latSpan / height;
      if (gx < px || step - gx < px || gy < py || step - gy < py) color = mix(color, [255, 255, 255], 0.14);
      const o = (y * width + x) * 3;
      rgb[o] = color[0];
      rgb[o + 1] = color[1];
      rgb[o + 2] = color[2];
    }
  }
  const radius = Math.max(6, Math.round(width / 90));
  for (const pin of req.pins) {
    let cx = ((pin.lng - west) / lonSpan) * width;
    cx = ((((cx % ((360 / lonSpan) * width)) + (360 / lonSpan) * width) % ((360 / lonSpan) * width)));
    const cy = ((north - pin.lat) / latSpan) * height;
    for (let y = Math.floor(cy - radius * 3); y <= Math.ceil(cy + radius * 3); y++) {
      for (let x = Math.floor(cx - radius * 3); x <= Math.ceil(cx + radius * 3); x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const d = Math.hypot(x - cx, y - cy);
        const o = (y * width + x) * 3;
        let color: number[] | undefined;
        if (d <= radius) color = [235, 52, 52];
        else if (d <= radius + 2) color = [255, 255, 255];
        else if (d <= radius * 3) {
          const t = 1 - (d - radius - 2) / (radius * 3 - radius - 2);
          color = mix([rgb[o], rgb[o + 1], rgb[o + 2]], [235, 52, 52], t * 0.35);
        }
        if (color) {
          rgb[o] = color[0];
          rgb[o + 1] = color[1];
          rgb[o + 2] = color[2];
        }
      }
    }
  }
  return png(width, height, rgb);
}

function zoomStep(zoom: number): number {
  return zoom >= 16 ? 1 : zoom >= 8 ? 2 : zoom >= 4 ? 5 : zoom >= 2 ? 10 : 30;
}
