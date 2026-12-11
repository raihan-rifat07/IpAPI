import { geoCircle, geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { useEffect, useRef } from "react";
import { feature, mesh } from "topojson-client";
import type { Topology } from "topojson-specification";
import countries110 from "world-atlas/countries-110m.json";
import { cn } from "../lib/utils";

export interface GlobePoint {
  lat: number;
  lng: number;
  size?: number;
}

export interface GlobeArc {
  from: [number, number];
  to: [number, number];
}

interface Props {
  markers?: GlobePoint[];
  arcs?: GlobeArc[];
  focus?: { lat: number; lng: number };
  className?: string;
}

const topology = countries110 as unknown as Topology;
const land = feature(topology, topology.objects.countries) as unknown as GeoJSON.FeatureCollection;
const borders = mesh(topology, topology.objects.countries as never, (a: unknown, b: unknown) => a !== b);
const graticule = geoGraticule10();

const deserts: { c: [number, number]; r: number }[] = [
  { c: [13, 25], r: 17 },
  { c: [45, 24], r: 11 },
  { c: [105, 42], r: 6 },
  { c: [134, -25], r: 12 },
  { c: [-70, -24], r: 6 },
  { c: [-112, 33], r: 6 },
  { c: [20, -23], r: 6 },
];

const jungles: { c: [number, number]; r: number }[] = [
  { c: [-62, -4], r: 12 },
  { c: [22, 0], r: 9 },
  { c: [110, 0], r: 8 },
];

const caps = [geoCircle().center([0, 90]).radius(24)(), geoCircle().center([0, -90]).radius(30)()];

const SKY = "#7db8ff";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const rand = seeded(7);
const STARS = Array.from({ length: 260 }, () => ({ x: rand(), y: rand(), s: rand() > 0.9 ? 2 : 1, a: 0.4 + rand() * 0.6, p: rand() * 6.28 })).filter((st) => (st.x - 0.5) ** 2 + (st.y - 0.5) ** 2 < 0.2 && (st.x - 0.5) ** 2 + (st.y - 0.5) ** 2 > 0.1);
const CLOUDS = Array.from({ length: 46 }, () => ({ lng: rand() * 360 - 180, lat: rand() * 130 - 65, r: 3 + rand() * 7, a: 0.1 + rand() * 0.18, v: 0.6 + rand() * 1.4 }));

function sunPoint(): [number, number] {
  const now = new Date();
  const day = (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5;
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10));
  const hours = now.getUTCHours() + now.getUTCMinutes() / 60;
  return [(12 - hours) * 15, declination];
}

export function Globe({ markers = [], arcs = [], focus, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ markers, arcs, focus });
  const rot = useRef({ lng: 20, lat: 18 });
  const drag = useRef({ active: false, x: 0, y: 0, resume: 0 });

  useEffect(() => {
    live.current = { markers, arcs, focus };
  }, [markers, arcs, focus]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let size = 0;
    const resize = () => {
      size = Math.max(120, el.clientWidth);
      el.width = size * dpr;
      el.height = size * dpr;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const projection = geoOrthographic().clipAngle(90).precision(0.4);
    const path = geoPath(projection, ctx);
    let raf = 0;
    const draw = (time: number) => {
      const { focus: f, markers: m, arcs: a } = live.current;
      const r = rot.current;
      if (!drag.current.active) {
        if (f && performance.now() > drag.current.resume) {
          let diff = f.lng - r.lng;
          diff = ((((diff + 180) % 360) + 360) % 360) - 180;
          r.lng += diff * 0.06;
          r.lat += (Math.min(Math.max(f.lat, -60), 60) * 0.7 - r.lat) * 0.06;
        } else if (!f) r.lng -= 0.16;
      }
      const radius = (size / 2) * 0.82;
      projection.translate([size / 2, size / 2]).scale(radius).rotate([-r.lng, -r.lat, 0]);
      const spin = performance.now() / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      for (const star of STARS) {
        const tw = 0.5 + 0.5 * Math.sin(time / 900 + star.p);
        ctx.fillStyle = `rgba(255,255,255,${0.15 + tw * 0.55 * star.a})`;
        ctx.fillRect(star.x * size, star.y * size, star.s, star.s);
      }

      const halo = ctx.createRadialGradient(size / 2, size / 2, radius * 0.96, size / 2, size / 2, radius * 1.16);
      halo.addColorStop(0, "rgba(110,175,255,0.55)");
      halo.addColorStop(1, "rgba(110,175,255,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius * 1.16, 0, Math.PI * 2);
      ctx.fill();

      const ocean = ctx.createRadialGradient(size * 0.4, size * 0.36, radius * 0.1, size / 2, size / 2, radius);
      ocean.addColorStop(0, "#2f7fd1");
      ocean.addColorStop(0.55, "#12569e");
      ocean.addColorStop(1, "#06274f");
      ctx.fillStyle = ocean;
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      path(graticule);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      path(land);
      ctx.fillStyle = "#4d8a3f";
      ctx.fill();
      ctx.clip();
      for (const j of jungles) {
        ctx.beginPath();
        path(geoCircle().center(j.c).radius(j.r)());
        ctx.fillStyle = "rgba(20,95,40,0.55)";
        ctx.fill();
      }
      for (const d of deserts) {
        ctx.beginPath();
        path(geoCircle().center(d.c).radius(d.r)());
        ctx.fillStyle = "rgba(212,176,106,0.78)";
        ctx.fill();
      }
      for (const cap of caps) {
        ctx.beginPath();
        path(cap);
        ctx.fillStyle = "rgba(246,250,255,0.96)";
        ctx.fill();
      }
      ctx.restore();

      ctx.beginPath();
      path(land);
      ctx.strokeStyle = "rgba(10,40,20,0.55)";
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.beginPath();
      path(borders);
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 0.45;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.clip();
      for (const cloud of CLOUDS) {
        const lng = cloud.lng + spin * cloud.v;
        ctx.beginPath();
        path(geoCircle().center([lng, cloud.lat]).radius(cloud.r)());
        ctx.fillStyle = `rgba(255,255,255,${cloud.a})`;
        ctx.fill();
      }
      const sun = sunPoint();
      ctx.beginPath();
      path(geoCircle().center([sun[0] + 180, -sun[1]]).radius(90)());
      ctx.fillStyle = "rgba(2,8,28,0.5)";
      ctx.fill();
      ctx.beginPath();
      path(geoCircle().center([sun[0] + 180, -sun[1]]).radius(90)());
      ctx.strokeStyle = "rgba(255,170,90,0.35)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      const shade = ctx.createRadialGradient(size * 0.36, size * 0.32, radius * 0.15, size / 2, size / 2, radius * 1.02);
      shade.addColorStop(0, "rgba(255,255,255,0.18)");
      shade.addColorStop(0.45, "rgba(0,0,0,0)");
      shade.addColorStop(1, "rgba(0,8,30,0.6)");
      ctx.fillStyle = shade;
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.fill();

      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
      ctx.strokeStyle = SKY;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      const visible = (lng: number, lat: number) => geoDistance([lng, lat], [r.lng, r.lat]) < Math.PI / 2 - 0.02;

      for (const arc of a) {
        const line = { type: "LineString" as const, coordinates: Array.from({ length: 48 }, (_, i) => geoInterpolate([arc.from[1], arc.from[0]], [arc.to[1], arc.to[0]])(i / 47)) };
        ctx.beginPath();
        path(line);
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 1.8;
        ctx.shadowColor = "rgba(255,209,102,0.9)";
        ctx.shadowBlur = 6;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      const pulse = (Math.sin(time / 380) + 1) / 2;
      for (const p of m) {
        if (!visible(p.lng, p.lat)) continue;
        const xy = projection([p.lng, p.lat]);
        if (!xy) continue;
        const base = Math.max(3.5, (p.size ?? 0.07) * radius * 0.7);
        ctx.beginPath();
        ctx.arc(xy[0], xy[1], base + 5 + pulse * 9, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,70,70,${0.55 - pulse * 0.45})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(xy[0], xy[1], base, 0, Math.PI * 2);
        ctx.fillStyle = "#ff3b3b";
        ctx.shadowColor = "rgba(255,60,60,0.95)";
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#fff";
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvas}
      className={cn("aspect-square w-full cursor-grab touch-none active:cursor-grabbing", className)}
      onPointerDown={(e) => {
        drag.current = { active: true, x: e.clientX, y: e.clientY, resume: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current.active) return;
        rot.current.lng -= (e.clientX - drag.current.x) * 0.4;
        rot.current.lat = Math.max(-80, Math.min(80, rot.current.lat + (e.clientY - drag.current.y) * 0.3));
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
      }}
      onPointerUp={() => {
        drag.current.active = false;
        drag.current.resume = performance.now() + 3500;
      }}
    />
  );
}
