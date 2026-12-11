export interface Point {
  latitude: number;
  longitude: number;
}

const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function haversineKm(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDeg(a: Point, b: Point): number {
  const dLon = rad(b.longitude - a.longitude);
  const y = Math.sin(dLon) * Math.cos(rad(b.latitude));
  const x =
    Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) -
    Math.sin(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function greatCircle(a: Point, b: Point, steps = 48): Point[] {
  const lat1 = rad(a.latitude);
  const lon1 = rad(a.longitude);
  const lat2 = rad(b.latitude);
  const lon2 = rad(b.longitude);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2));
  if (d === 0) return [a];
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    out.push({ latitude: deg(Math.atan2(z, Math.sqrt(x * x + y * y))), longitude: deg(Math.atan2(y, x)) });
  }
  return out;
}

export function geoMedian(points: Point[]): Point | undefined {
  if (!points.length) return undefined;
  const med = (values: number[]) => {
    const sorted = [...values].sort((x, y) => x - y);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  return { latitude: med(points.map((p) => p.latitude)), longitude: med(points.map((p) => p.longitude)) };
}

export function formatCoordinates(point: Point): string {
  const fmt = (value: number, pos: string, neg: string) => {
    const abs = Math.abs(value);
    const d = Math.floor(abs);
    const m = Math.floor((abs - d) * 60);
    const s = ((abs - d) * 60 - m) * 60;
    return `${d}°${String(m).padStart(2, "0")}′${s.toFixed(1).padStart(4, "0")}″${value >= 0 ? pos : neg}`;
  };
  return `${fmt(point.latitude, "N", "S")} ${fmt(point.longitude, "E", "W")}`;
}

export function mapLinks(point: Point): { openstreetmap: string; google: string; apple: string } {
  const { latitude, longitude } = point;
  return {
    openstreetmap: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=11/${latitude}/${longitude}`,
    google: `https://www.google.com/maps?q=${latitude},${longitude}`,
    apple: `https://maps.apple.com/?ll=${latitude},${longitude}&q=${latitude},${longitude}`,
  };
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 100) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
}
