import { geoGraticule10, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";
import { useMemo } from "react";
import { cn } from "../lib/utils";

const topology = land110 as unknown as Topology;
const land = feature(topology, topology.objects.land);

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
  muted?: boolean;
}

export interface MapLine {
  from: [number, number];
  to: [number, number];
}

const W = 960;
const H = 500;

export function FlatMap({ points, lines = [], centerLng, className }: { points: MapPoint[]; lines?: MapLine[]; centerLng?: number; className?: string }) {
  const { path, project, graticule } = useMemo(() => {
    const projection = geoNaturalEarth1()
      .rotate([-(centerLng ?? points[0]?.lng ?? 10), 0])
      .fitExtent(
        [
          [8, 8],
          [W - 8, H - 8],
        ],
        { type: "Sphere" },
      );
    return { path: geoPath(projection), project: (p: [number, number]) => projection(p), graticule: geoGraticule10() };
  }, [centerLng, points]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("h-auto w-full", className)} role="img" aria-label="World map">
      <path d={path({ type: "Sphere" }) ?? ""} fill="none" stroke="var(--line2)" />
      <path d={path(graticule) ?? ""} fill="none" stroke="var(--line)" strokeWidth="0.6" />
      <path d={path(land) ?? ""} fill="var(--card2)" stroke="var(--line2)" strokeWidth="0.6" />
      {lines.map((line, i) => (
        <path
          key={i}
          d={path({ type: "LineString", coordinates: [[line.from[1], line.from[0]], [line.to[1], line.to[0]]] }) ?? ""}
          fill="none"
          stroke="var(--fg)"
          strokeOpacity="0.7"
          strokeWidth="1.4"
          className="dash"
        />
      ))}
      {points.map((point, i) => {
        const xy = project([point.lng, point.lat]);
        if (!xy) return null;
        return (
          <g key={i} transform={`translate(${xy[0]} ${xy[1]})`}>
            {!point.muted && <circle r="10" fill="var(--fg)" opacity="0.25" className="pulse-ring" />}
            <circle r={point.muted ? 3.5 : 5.5} fill="var(--fg)" stroke="var(--bg)" strokeWidth="2" opacity={point.muted ? 0.75 : 1} />
            {point.label && (
              <text x="10" y="4" fontSize="12" fill="var(--fg)" fontFamily="var(--font-mono)" paintOrder="stroke" stroke="var(--bg)" strokeWidth="3">
                {point.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
