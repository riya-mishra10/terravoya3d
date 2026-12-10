import type { DailyForecast, RealLandmark } from "./travelApi";

export type TravelPace = "relaxed" | "balanced" | "explorer";

export interface ItineraryStop {
  slot: "Morning" | "Afternoon" | "Golden Hour";
  landmark: RealLandmark;
  legDistanceKm: number;
  estTransitMin: number;
}

export interface ItineraryDay {
  dayNumber: number;
  date: string;
  weatherSummary: string;
  tempRange: string;
  precipProb: number;
  advisory: string;
  stops: ItineraryStop[];
  totalRouteKm: number;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function buildOptimalItinerary(
  landmarks: RealLandmark[],
  days: number,
  pace: TravelPace,
  dailyForecast: DailyForecast[],
): ItineraryDay[] {
  const clampedDays = Math.max(1, Math.min(7, days));
  const stopsPerDay = pace === "relaxed" ? 2 : pace === "balanced" ? 3 : 4;
  const pool = [...landmarks];
  const slots: Array<"Morning" | "Afternoon" | "Golden Hour"> = [
    "Morning",
    "Afternoon",
    "Golden Hour",
  ];

  // Nearest-neighbor TSP tour across available landmarks
  const ordered: RealLandmark[] = [];
  if (pool.length > 0) {
    ordered.push(pool.shift()!);
    while (pool.length > 0) {
      const last = ordered[ordered.length - 1];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const d = haversineKm(last.lat, last.lon, pool[i].lat, pool[i].lon);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      ordered.push(pool.splice(bestIdx, 1)[0]);
    }
  }

  const result: ItineraryDay[] = [];
  let cursor = 0;

  for (let d = 0; d < clampedDays; d++) {
    const weather = dailyForecast[d] ?? dailyForecast[0];
    const dayLandmarks = ordered.slice(cursor, cursor + stopsPerDay);
    cursor += stopsPerDay;

    let totalRouteKm = 0;
    const stops: ItineraryStop[] = dayLandmarks.map((lm, idx) => {
      const legDistanceKm =
        idx === 0
          ? lm.distKm
          : Number(
              haversineKm(
                dayLandmarks[idx - 1].lat,
                dayLandmarks[idx - 1].lon,
                lm.lat,
                lm.lon,
              ).toFixed(2),
            );
      totalRouteKm += legDistanceKm;
      const estTransitMin = Math.max(5, Math.round((legDistanceKm / 24) * 60 + 6));
      return {
        slot: slots[Math.min(idx, slots.length - 1)],
        landmark: lm,
        legDistanceKm,
        estTransitMin,
      };
    });

    let advisory = "Ideal outdoor conditions — prioritize viewpoints at golden hour.";
    if (weather) {
      if (weather.precipProb >= 55) {
        advisory = `High rain probability (${weather.precipProb}%) — pair indoor cultural museums with covered transit.`;
      } else if (weather.tempMax >= 33) {
        advisory = `Peak afternoon heat (${weather.tempMax}°C) — schedule outdoor walks early morning & sunset.`;
      } else if (weather.tempMin <= 4) {
        advisory = `Crisp cold air (low ${weather.tempMin}°C) — pack thermal layers and plan warm cafe stops.`;
      } else if (weather.uvMax >= 8) {
        advisory = `Very high UV index (${weather.uvMax}) — carry SPF 50+ & polarized sunglasses.`;
      }
    }

    result.push({
      dayNumber: d + 1,
      date: weather?.date ?? `Day ${d + 1}`,
      weatherSummary: weather?.label ?? "Clear",
      tempRange: weather ? `${weather.tempMin}°–${weather.tempMax}°C` : "20°–26°C",
      precipProb: weather?.precipProb ?? 0,
      advisory,
      stops,
      totalRouteKm: Number(totalRouteKm.toFixed(2)),
    });
  }

  return result;
}

export function generatePackingChecklist(daily: DailyForecast[], elevationM = 0): string[] {
  const items = new Set<string>([
    "Passport / Government ID & digital backups",
    "Universal GaN power adapter & 20,000mAh powerbank",
    "Comfortable broken-in walking shoes",
    "Offline maps downloaded + eSIM / roaming check",
  ]);

  const maxT = daily.length ? Math.max(...daily.map((d) => d.tempMax)) : 24;
  const minT = daily.length ? Math.min(...daily.map((d) => d.tempMin)) : 14;
  const maxRain = daily.length ? Math.max(...daily.map((d) => d.precipProb)) : 10;
  const maxUv = daily.length ? Math.max(...daily.map((d) => d.uvMax)) : 4;

  if (maxRain >= 40) {
    items.add("Packable waterproof shell jacket & compact umbrella");
    items.add("Waterproof dry pouch for phone & passport");
  }
  if (minT <= 8) {
    items.add("Merino thermal base layers & insulated down jacket");
    items.add("Warm beanie, gloves & lip balm");
  }
  if (maxT >= 28) {
    items.add("Breathable linen/moisture-wicking shirts & electrolytes");
  }
  if (maxUv >= 6) {
    items.add("SPF 50+ broad-spectrum sunscreen & UV400 sunglasses");
  }
  if (elevationM >= 2500) {
    items.add("High-altitude hydration flask & pulse oximeter / acclimatization plan");
  }

  return Array.from(items);
}

export function exportItineraryMarkdown(
  cityName: string,
  country: string,
  days: ItineraryDay[],
): string {
  const lines = [`# ${cityName}, ${country} — TerraVoya3D Route Plan`, ""];
  for (const d of days) {
    lines.push(`## Day ${d.dayNumber} (${d.date}) · ${d.weatherSummary} (${d.tempRange})`);
    lines.push(`> ${d.advisory}`);
    lines.push("");
    for (const s of d.stops) {
      lines.push(
        `- **${s.slot}** — [${s.landmark.title}](${s.landmark.wikiUrl}) (${s.legDistanceKm} km, ~${s.estTransitMin} min transit)`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
