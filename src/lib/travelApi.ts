export interface GeoDestination {
  id: string;
  name: string;
  country: string;
  admin1?: string;
  lat: number;
  lon: number;
  timezone: string;
  elevation?: number;
  tagline?: string;
  defaultCurrency?: string;
}

export interface DailyForecast {
  date: string;
  weatherCode: number;
  label: string;
  tempMax: number;
  tempMin: number;
  precipProb: number;
  uvMax: number;
  windMax: number;
}

export interface LiveWeatherReport {
  tempC: number;
  apparentC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  conditionLabel: string;
  isDay: boolean;
  usAqi: number | null;
  pm25: number | null;
  daily: DailyForecast[];
}

export interface RealLandmark {
  pageId: number;
  title: string;
  lat: number;
  lon: number;
  distKm: number;
  extract: string;
  thumbnailUrl?: string;
  wikiUrl: string;
  category: "Culture & Heritage" | "Nature & Viewpoint" | "City & District" | "Landmark";
}

export const FEATURED_DESTINATIONS: GeoDestination[] = [
  {
    id: "tokyo",
    name: "Tokyo",
    country: "Japan",
    lat: 35.6762,
    lon: 139.6503,
    timezone: "Asia/Tokyo",
    elevation: 40,
    tagline: "Neon shrines, Michelin alleys & bullet-train precision",
    defaultCurrency: "JPY",
  },
  {
    id: "paris",
    name: "Paris",
    country: "France",
    lat: 48.8566,
    lon: 2.3522,
    timezone: "Europe/Paris",
    elevation: 35,
    tagline: "Seine twilight, art boulevards & patisserie mornings",
    defaultCurrency: "EUR",
  },
  {
    id: "bali",
    name: "Ubud, Bali",
    country: "Indonesia",
    lat: -8.5069,
    lon: 115.2625,
    timezone: "Asia/Makassar",
    elevation: 210,
    tagline: "Emerald rice terraces, cliff temples & surf coves",
    defaultCurrency: "IDR",
  },
  {
    id: "reykjavik",
    name: "Reykjavik",
    country: "Iceland",
    lat: 64.1466,
    lon: -21.9426,
    timezone: "Atlantic/Reykjavik",
    elevation: 14,
    tagline: "Aurora skies, geothermal lagoons & basalt waterfalls",
    defaultCurrency: "ISK",
  },
  {
    id: "leh",
    name: "Leh Ladakh",
    country: "India",
    lat: 34.1526,
    lon: 77.5771,
    timezone: "Asia/Kolkata",
    elevation: 3500,
    tagline: "High-altitude Himalayan passes, monasteries & turquoise lakes",
    defaultCurrency: "INR",
  },
  {
    id: "interlaken",
    name: "Interlaken",
    country: "Switzerland",
    lat: 46.6863,
    lon: 7.8632,
    timezone: "Europe/Zurich",
    elevation: 568,
    tagline: "Alpine glaciers, emerald lakes & panoramic cogwheel trains",
    defaultCurrency: "CHF",
  },
  {
    id: "santorini",
    name: "Santorini",
    country: "Greece",
    lat: 36.3932,
    lon: 25.4615,
    timezone: "Europe/Athens",
    elevation: 180,
    tagline: "Caldera cliffside sunsets, white domes & Aegean coves",
    defaultCurrency: "EUR",
  },
  {
    id: "newyork",
    name: "New York",
    country: "United States",
    lat: 40.7128,
    lon: -74.006,
    timezone: "America/New_York",
    elevation: 10,
    tagline: "Skyline observatories, Broadway nights & global neighborhoods",
    defaultCurrency: "USD",
  },
];

export const ORIGIN_HUBS: GeoDestination[] = [
  { id: "del", name: "New Delhi", country: "India", lat: 28.6139, lon: 77.209, timezone: "Asia/Kolkata" },
  { id: "bom", name: "Mumbai", country: "India", lat: 19.076, lon: 72.8777, timezone: "Asia/Kolkata" },
  { id: "lon", name: "London", country: "UK", lat: 51.5072, lon: -0.1276, timezone: "Europe/London" },
  { id: "sin", name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198, timezone: "Asia/Singapore" },
  { id: "dxb", name: "Dubai", country: "UAE", lat: 25.2048, lon: 55.2708, timezone: "Asia/Dubai" },
  { id: "nyc", name: "New York", country: "USA", lat: 40.7128, lon: -74.006, timezone: "America/New_York" },
];

export function decodeWmoWeather(code: number): string {
  if (code === 0) return "Clear Sky";
  if (code <= 2) return "Partly Cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Mist / Fog";
  if (code <= 57) return "Light Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snowfall";
  if (code <= 82) return "Rain Showers";
  if (code <= 86) return "Snow Showers";
  return "Thunderstorm";
}

export async function searchDestinations(query: string): Promise<GeoDestination[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Geocoding failed");
  const data = (await res.json()) as {
    results?: Array<{
      id: number;
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
      elevation?: number;
    }>;
  };
  return (data.results ?? []).map((r) => ({
    id: String(r.id),
    name: r.name,
    country: r.country ?? "",
    admin1: r.admin1,
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone ?? "UTC",
    elevation: r.elevation,
  }));
}

export async function fetchWeatherAndAqi(lat: number, lon: number): Promise<LiveWeatherReport> {
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;

  const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`;

  const [wRes, aRes] = await Promise.all([fetch(weatherUrl), fetch(aqiUrl).catch(() => null)]);
  if (!wRes.ok) throw new Error("Weather service unavailable");
  const wJson = (await wRes.json()) as {
    current: {
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      wind_speed_10m: number;
      weather_code: number;
      is_day: number;
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_probability_max: number[];
      uv_index_max: number[];
      wind_speed_10m_max: number[];
    };
  };

  let usAqi: number | null = null;
  let pm25: number | null = null;
  if (aRes && aRes.ok) {
    const aJson = (await aRes.json()) as { current?: { us_aqi?: number; pm2_5?: number } };
    usAqi = aJson.current?.us_aqi ?? null;
    pm25 = aJson.current?.pm2_5 ?? null;
  }

  const daily: DailyForecast[] = wJson.daily.time.map((date, i) => ({
    date,
    weatherCode: wJson.daily.weather_code[i] ?? 0,
    label: decodeWmoWeather(wJson.daily.weather_code[i] ?? 0),
    tempMax: Math.round(wJson.daily.temperature_2m_max[i] ?? 20),
    tempMin: Math.round(wJson.daily.temperature_2m_min[i] ?? 12),
    precipProb: wJson.daily.precipitation_probability_max[i] ?? 0,
    uvMax: Math.round(wJson.daily.uv_index_max[i] ?? 4),
    windMax: Math.round(wJson.daily.wind_speed_10m_max[i] ?? 10),
  }));

  return {
    tempC: Math.round(wJson.current.temperature_2m),
    apparentC: Math.round(wJson.current.apparent_temperature),
    humidity: Math.round(wJson.current.relative_humidity_2m),
    windKmh: Math.round(wJson.current.wind_speed_10m),
    weatherCode: wJson.current.weather_code,
    conditionLabel: decodeWmoWeather(wJson.current.weather_code),
    isDay: wJson.current.is_day === 1,
    usAqi,
    pm25,
    daily,
  };
}

function classifyLandmark(title: string, extract: string): RealLandmark["category"] {
  const txt = `${title} ${extract}`.toLowerCase();
  if (/museum|temple|shrine|cathedral|palace|castle|monastery|mosque|historic|monument|memorial/.test(txt)) {
    return "Culture & Heritage";
  }
  if (/park|lake|mountain|beach|waterfall|glacier|garden|peak|volcano|bay|island|valley/.test(txt)) {
    return "Nature & Viewpoint";
  }
  if (/station|square|district|quarter|market|avenue|bridge|harbor|street/.test(txt)) {
    return "City & District";
  }
  return "Landmark";
}

export async function fetchNearbyLandmarks(lat: number, lon: number): Promise<RealLandmark[]> {
  const geoUrl =
    `https://en.wikipedia.org/w/api.php?action=query&list=geosearch` +
    `&gscoord=${lat}|${lon}&gsradius=10000&gslimit=16&format=json&origin=*`;
  const res = await fetch(geoUrl);
  if (!res.ok) return [];
  const json = (await res.json()) as {
    query?: {
      geosearch?: Array<{ pageid: number; title: string; lat: number; lon: number; dist: number }>;
    };
  };
  const places = json.query?.geosearch ?? [];
  if (places.length === 0) return [];

  const enriched = await Promise.all(
    places.slice(0, 12).map(async (p) => {
      try {
        const sumRes = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(p.title)}`,
        );
        if (!sumRes.ok) throw new Error("no summary");
        const sum = (await sumRes.json()) as {
          extract?: string;
          thumbnail?: { source?: string };
          content_urls?: { desktop?: { page?: string } };
        };
        const extract = sum.extract ?? "Notable destination point of interest.";
        return {
          pageId: p.pageid,
          title: p.title,
          lat: p.lat,
          lon: p.lon,
          distKm: Number((p.dist / 1000).toFixed(2)),
          extract,
          thumbnailUrl: sum.thumbnail?.source,
          wikiUrl: sum.content_urls?.desktop?.page ?? `https://en.wikipedia.org/?curid=${p.pageid}`,
          category: classifyLandmark(p.title, extract),
        } satisfies RealLandmark;
      } catch {
        return {
          pageId: p.pageid,
          title: p.title,
          lat: p.lat,
          lon: p.lon,
          distKm: Number((p.dist / 1000).toFixed(2)),
          extract: "Explore this notable local site.",
          wikiUrl: `https://en.wikipedia.org/?curid=${p.pageid}`,
          category: classifyLandmark(p.title, ""),
        } satisfies RealLandmark;
      }
    }),
  );

  return enriched;
}

export async function fetchExchangeRates(base = "USD"): Promise<Record<string, number>> {
  const res = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`);
  if (!res.ok) throw new Error("Currency service unavailable");
  const json = (await res.json()) as { rates: Record<string, number> };
  return { [base]: 1, ...json.rates };
}
