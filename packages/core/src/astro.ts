import { getMoonIllumination, getPosition, getTimes } from "suncalc";
import type { AstroInfo } from "./types";

const MOON_NAMES = [
  "New Moon",
  "Waxing Crescent",
  "First Quarter",
  "Waxing Gibbous",
  "Full Moon",
  "Waning Gibbous",
  "Last Quarter",
  "Waning Crescent",
];

export function moonPhaseName(phase: number): string {
  return MOON_NAMES[Math.floor(((phase + 1 / 16) % 1) * 8)];
}

const isValid = (date: Date | null | undefined): date is Date => date instanceof Date && !Number.isNaN(date.getTime());

export function astroInfo(latitude: number, longitude: number, now = new Date()): AstroInfo {
  const times = getTimes(now, latitude, longitude);
  const moon = getMoonIllumination(now);
  const position = getPosition(now, latitude, longitude);
  const sunrise = isValid(times.sunrise) ? times.sunrise : undefined;
  const sunset = isValid(times.sunset) ? times.sunset : undefined;
  let dayLengthMinutes: number | undefined;
  if (sunrise && sunset) {
    let diff = (sunset.getTime() - sunrise.getTime()) / 60000;
    if (diff < 0) diff += 1440;
    dayLengthMinutes = Math.round(diff);
  }
  return {
    sunrise: sunrise?.toISOString(),
    sunset: sunset?.toISOString(),
    dayLengthMinutes,
    isDaylight: position.altitude > 0,
    moonPhase: moonPhaseName(moon.phase),
    moonIllumination: Math.round(moon.fraction * 100),
  };
}

export function zoneInfo(timezone: string, now = new Date()): { offsetMinutes: number; localTime: string } | undefined {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "longOffset",
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const match = get("timeZoneName").match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
    const offsetMinutes = match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0)) : 0;
    const abs = Math.abs(offsetMinutes);
    const offset = `${offsetMinutes < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
    return {
      offsetMinutes,
      localTime: `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}${offset}`,
    };
  } catch {
    return undefined;
  }
}
