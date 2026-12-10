import { describe, expect, it } from "vitest";
import {
  buildOptimalItinerary,
  generatePackingChecklist,
  haversineKm,
} from "../src/lib/itineraryOptimizer";
import { decodeWmoWeather, RealLandmark } from "../src/lib/travelApi";

describe("TerraVoya3D spatial itinerary optimizer", () => {
  it("computes accurate great-circle Haversine distance", () => {
    const delToTokyo = haversineKm(28.6139, 77.209, 35.6762, 139.6503);
    expect(delToTokyo).toBeGreaterThan(5800);
    expect(delToTokyo).toBeLessThan(5950);
  });

  it("clusters landmarks via nearest-neighbor TSP and adapts to weather", () => {
    const landmarks: RealLandmark[] = [
      {
        pageId: 1,
        title: "Senso-ji",
        lat: 35.7148,
        lon: 139.7967,
        distKm: 2,
        extract: "Historic Buddhist temple",
        wikiUrl: "https://en.wikipedia.org/wiki/Senso-ji",
        category: "Culture & Heritage",
      },
      {
        pageId: 2,
        title: "Shibuya Crossing",
        lat: 35.6595,
        lon: 139.7004,
        distKm: 4,
        extract: "Famous pedestrian scramble",
        wikiUrl: "https://en.wikipedia.org/wiki/Shibuya",
        category: "City & District",
      },
      {
        pageId: 3,
        title: "Meiji Shrine",
        lat: 35.6764,
        lon: 139.6993,
        distKm: 3.5,
        extract: "Shinto forest shrine",
        wikiUrl: "https://en.wikipedia.org/wiki/Meiji_Shrine",
        category: "Culture & Heritage",
      },
    ];

    const days = buildOptimalItinerary(landmarks, 1, "balanced", [
      {
        date: "2026-12-11",
        weatherCode: 63,
        label: decodeWmoWeather(63),
        tempMax: 16,
        tempMin: 9,
        precipProb: 75,
        uvMax: 3,
        windMax: 18,
      },
    ]);

    expect(days).toHaveLength(1);
    expect(days[0].stops).toHaveLength(3);
    expect(days[0].advisory).toContain("High rain probability");
  });

  it("calibrates packing checklist for rain and high altitude", () => {
    const list = generatePackingChecklist(
      [
        {
          date: "2026-12-11",
          weatherCode: 61,
          label: "Rain",
          tempMax: 12,
          tempMin: 2,
          precipProb: 60,
          uvMax: 7,
          windMax: 20,
        },
      ],
      3500,
    );
    expect(list.some((x) => x.includes("waterproof"))).toBe(true);
    expect(list.some((x) => x.includes("High-altitude"))).toBe(true);
  });
});
