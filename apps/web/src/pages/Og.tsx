import { Globe } from "../components/Globe";
import { LogoMark } from "../components/Logo";

const CITIES = [
  { lat: 37.77, lng: -122.42 },
  { lat: 40.71, lng: -74.0 },
  { lat: 51.5, lng: -0.12 },
  { lat: 52.52, lng: 13.4 },
  { lat: 25.2, lng: 55.27 },
  { lat: 19.07, lng: 72.87 },
  { lat: 23.81, lng: 90.41 },
  { lat: 1.35, lng: 103.82 },
  { lat: 35.68, lng: 139.69 },
  { lat: -33.86, lng: 151.2 },
  { lat: -23.55, lng: -46.63 },
  { lat: -1.29, lng: 36.82 },
];

export default function Og() {
  return (
    <div className="relative h-[630px] w-[1200px] overflow-hidden bg-bg text-fg">
      <div className="bg-stage" style={{ position: "absolute" }} />
      <div className="absolute -right-24 top-1/2 w-[760px] -translate-y-1/2">
        <Globe markers={CITIES.map((c) => ({ ...c, size: 0.06 }))} arcs={[{ from: [37.77, -122.42], to: [51.5, -0.12] }, { from: [51.5, -0.12], to: [23.81, 90.41] }, { from: [23.81, 90.41], to: [35.68, 139.69] }, { from: [1.35, 103.82], to: [-33.86, 151.2] }]} />
      </div>
      <div className="relative flex h-full flex-col justify-between p-16">
        <div className="flex items-center gap-4">
          <LogoMark size={52} spin={false} />
          <span className="text-3xl font-semibold uppercase tracking-[0.2em]">Tracker</span>
        </div>
        <div className="max-w-[640px]">
          <h1 className="text-[68px] font-semibold leading-[1.02] tracking-tight">IP intelligence from every angle</h1>
          <p className="mt-6 text-2xl text-muted">Geolocation, network, risk, exposure and live routing for any address.</p>
          <div className="mt-8 flex gap-3 text-lg">
            {["Web", "API", "CLI", "Terminal UI"].map((x) => (
              <span key={x} className="rounded-full border border-line2 px-5 py-2 text-muted">{x}</span>
            ))}
          </div>
        </div>
        <p className="font-mono text-xl text-muted">$ tracker 8.8.8.8</p>
      </div>
    </div>
  );
}
