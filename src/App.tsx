import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  CloudRain,
  Compass,
  Coins,
  Download,
  Globe2,
  MapPin,
  Navigation,
  Plane,
  Search,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react";
import { Globe3D } from "./components/Globe3D";
import {
  buildOptimalItinerary,
  exportItineraryMarkdown,
  generatePackingChecklist,
  haversineKm,
  TravelPace,
} from "./lib/itineraryOptimizer";
import {
  FEATURED_DESTINATIONS,
  fetchExchangeRates,
  fetchNearbyLandmarks,
  fetchWeatherAndAqi,
  GeoDestination,
  LiveWeatherReport,
  ORIGIN_HUBS,
  RealLandmark,
  searchDestinations,
} from "./lib/travelApi";

export function App() {
  const [origin, setOrigin] = useState<GeoDestination>(ORIGIN_HUBS[0]);
  const [destination, setDestination] = useState<GeoDestination>(FEATURED_DESTINATIONS[0]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeoDestination[]>([]);

  const [weather, setWeather] = useState<LiveWeatherReport | null>(null);
  const [landmarks, setLandmarks] = useState<RealLandmark[]>([]);
  const [rates, setRates] = useState<Record<string, number>>({ USD: 1, INR: 84, EUR: 0.92, JPY: 152 });
  const [loading, setLoading] = useState(true);

  const [tripDays, setTripDays] = useState(3);
  const [pace, setPace] = useState<TravelPace>("balanced");
  const [baseCurrency, setBaseCurrency] = useState("INR");
  const [targetCurrency, setTargetCurrency] = useState("JPY");
  const [dailyBudgetBase, setDailyBudgetBase] = useState(12000);
  const [activeTab, setActiveTab] = useState<"itinerary" | "landmarks" | "budget">("itinerary");
  const [checkedPack, setCheckedPack] = useState<Record<string, boolean>>({});

  const loadDestinationIntel = useCallback(async (dest: GeoDestination) => {
    setLoading(true);
    try {
      const [w, lm] = await Promise.all([
        fetchWeatherAndAqi(dest.lat, dest.lon),
        fetchNearbyLandmarks(dest.lat, dest.lon),
      ]);
      setWeather(w);
      setLandmarks(lm);
      if (dest.defaultCurrency && dest.defaultCurrency !== baseCurrency) {
        setTargetCurrency(dest.defaultCurrency);
      }
    } finally {
      setLoading(false);
    }
  }, [baseCurrency]);

  useEffect(() => {
    void loadDestinationIntel(destination);
  }, [destination, loadDestinationIntel]);

  useEffect(() => {
    void fetchExchangeRates(baseCurrency)
      .then(setRates)
      .catch(() => undefined);
  }, [baseCurrency]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (searchQuery.trim().length >= 2) {
        void searchDestinations(searchQuery).then(setSearchResults).catch(() => setSearchResults([]));
      } else {
        setSearchResults([]);
      }
    }, 320);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const flightDistanceKm = useMemo(
    () => Math.round(haversineKm(origin.lat, origin.lon, destination.lat, destination.lon)),
    [origin, destination],
  );
  const estFlightHours = useMemo(() => (flightDistanceKm / 840 + 0.6).toFixed(1), [flightDistanceKm]);

  const itinerary = useMemo(
    () => buildOptimalItinerary(landmarks, tripDays, pace, weather?.daily ?? []),
    [landmarks, tripDays, pace, weather],
  );

  const packingList = useMemo(
    () => generatePackingChecklist(weather?.daily ?? [], destination.elevation ?? 0),
    [weather, destination.elevation],
  );

  const fxRate = rates[targetCurrency] ?? 1;
  const totalTripBase = dailyBudgetBase * tripDays;
  const totalTripTarget = totalTripBase * fxRate;

  const handleExportMd = () => {
    const md = exportItineraryMarkdown(destination.name, destination.country, itinerary);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${destination.name.toLowerCase().replace(/\s+/g, "-")}-itinerary.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen text-slate-100">
      {/* Top Editorial Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050814]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-teal-400/40 bg-gradient-to-br from-teal-400/20 to-amber-400/20 shadow-[0_0_24px_rgba(45,212,191,0.2)]">
              <Globe2 className="h-5 w-5 text-teal-300" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wide text-white">
                TerraVoya <span className="text-teal-300">3D</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Real-Time 3D Globe, Weather-Aware Route Optimizer &amp; Live Destination Studio
              </p>
            </div>
          </div>

          {/* Live Global Destination Search */}
          <div className="relative flex flex-1 items-center justify-end gap-2 sm:max-w-md">
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-teal-300" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any city worldwide (e.g. Kyoto, Zurich, Goa)..."
                className="w-full rounded-2xl border border-white/15 bg-slate-900/90 py-2 pl-10 pr-4 text-xs text-white placeholder-slate-400 outline-none transition focus:border-teal-400/70"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-2xl border border-white/15 bg-[#090F24] shadow-2xl">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setDestination(res);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition hover:bg-teal-500/15"
                    >
                      <span className="font-semibold text-white">
                        {res.name}
                        {res.admin1 ? `, ${res.admin1}` : ""}
                      </span>
                      <span className="font-mono text-[11px] text-teal-300">{res.country}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <select
              value={origin.id}
              onChange={(e) => {
                const found = ORIGIN_HUBS.find((h) => h.id === e.target.value);
                if (found) setOrigin(found);
              }}
              aria-label="Origin City"
              className="rounded-2xl border border-white/15 bg-slate-900/90 px-3 py-2 font-mono text-xs text-amber-200 outline-none"
            >
              {ORIGIN_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  From: {hub.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Featured Destination Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {FEATURED_DESTINATIONS.map((dest) => {
            const active = destination.id === dest.id;
            return (
              <motion.button
                key={dest.id}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => setDestination(dest)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-teal-400/70 bg-teal-400/15 text-teal-100 shadow-[0_0_20px_rgba(45,212,191,0.2)]"
                    : "border-white/10 bg-slate-900/70 text-slate-300 hover:border-amber-400/40 hover:text-white"
                }`}
              >
                {dest.name}
              </motion.button>
            );
          })}
        </div>

        {/* Hero Split: 3D Interactive Globe + Live Telemetry Briefing */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Globe3D
              origin={origin}
              destination={destination}
              featured={FEATURED_DESTINATIONS}
              onSelectDestination={setDestination}
            />
          </div>

          <motion.div
            key={destination.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-gradient-to-b from-[#0A1228]/95 to-[#060A18]/95 p-6 shadow-2xl lg:col-span-5"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-teal-300">
                  <Sparkles className="h-3 w-3" /> Live Destination Telemetry
                </span>
                <span className="font-mono text-xs text-slate-400">{destination.timezone}</span>
              </div>

              <h2 className="font-display mt-3 text-4xl font-bold text-white">
                {destination.name}
                <span className="ml-2 text-2xl font-normal italic text-amber-300">
                  {destination.country}
                </span>
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {destination.tagline ??
                  `Real-time weather, air quality, Wikipedia geo-landmarks & TSP route optimization for ${destination.name}.`}
              </p>

              {/* Live Flight & Weather Cards */}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Plane className="h-3.5 w-3.5 text-amber-300" />
                    Great-Circle Flight
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    {flightDistanceKm.toLocaleString()} km
                  </div>
                  <div className="font-mono text-[11px] text-amber-200">
                    ~{estFlightHours} hrs from {origin.name}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Sun className="h-3.5 w-3.5 text-teal-300" />
                    Live Weather
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    {weather ? `${weather.tempC}°C` : "..."}
                  </div>
                  <div className="font-mono text-[11px] text-teal-200">
                    {weather ? `${weather.conditionLabel} · Feels ${weather.apparentC}°C` : "Syncing..."}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Wind className="h-3.5 w-3.5 text-sky-300" />
                    Air Quality &amp; Wind
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-white">
                    {weather?.usAqi !== null && weather?.usAqi !== undefined
                      ? `AQI ${weather.usAqi}`
                      : "AQI --"}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">
                    Wind {weather?.windKmh ?? "--"} km/h · Hum {weather?.humidity ?? "--"}%
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Compass className="h-3.5 w-3.5 text-rose-300" />
                    Live FX Benchmark
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-white">
                    1 {baseCurrency} = {fxRate.toFixed(2)} {targetCurrency}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">ECB Live Daily Rate</div>
                </div>
              </div>
            </div>

            {/* 7-Day Weather Strip */}
            {weather && (
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  7-Day Forecast
                </div>
                <div className="grid grid-cols-7 gap-1.5 text-center font-mono text-[10px]">
                  {weather.daily.slice(0, 7).map((d) => (
                    <div
                      key={d.date}
                      className="rounded-xl border border-white/5 bg-slate-950/80 px-1 py-2"
                    >
                      <div className="text-slate-400">{d.date.slice(5)}</div>
                      <div className="my-1 font-bold text-white">{d.tempMax}°</div>
                      <div className="text-sky-300">{d.precipProb}%💧</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </section>

        {/* Planner Controls + Tabs */}
        <section className="rounded-3xl border border-white/10 bg-[#080E20]/90 p-5 shadow-xl">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <TabBtn
                active={activeTab === "itinerary"}
                onClick={() => setActiveTab("itinerary")}
                icon={<Calendar className="h-4 w-4" />}
                label="AI Route Itinerary"
              />
              <TabBtn
                active={activeTab === "landmarks"}
                onClick={() => setActiveTab("landmarks")}
                icon={<MapPin className="h-4 w-4" />}
                label={`Real Landmarks (${landmarks.length})`}
              />
              <TabBtn
                active={activeTab === "budget"}
                onClick={() => setActiveTab("budget")}
                icon={<Coins className="h-4 w-4" />}
                label="Budget, FX & Packing"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-1.5 text-xs">
                <span className="text-slate-400">Days:</span>
                <select
                  value={tripDays}
                  onChange={(e) => setTripDays(Number(e.target.value))}
                  className="bg-transparent font-mono font-bold text-teal-300 outline-none"
                >
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d} className="bg-slate-900">
                      {d} {d === 1 ? "Day" : "Days"}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-1.5 text-xs">
                <span className="text-slate-400">Pace:</span>
                <select
                  value={pace}
                  onChange={(e) => setPace(e.target.value as TravelPace)}
                  className="bg-transparent font-mono font-bold text-amber-300 outline-none"
                >
                  <option value="relaxed" className="bg-slate-900">Relaxed (2/day)</option>
                  <option value="balanced" className="bg-slate-900">Balanced (3/day)</option>
                  <option value="explorer" className="bg-slate-900">Explorer (4/day)</option>
                </select>
              </label>

              <button
                type="button"
                onClick={handleExportMd}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110"
              >
                <Download className="h-3.5 w-3.5" />
                Export Itinerary
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="py-14 text-center font-mono text-xs text-teal-300"
              >
                Synchronizing live Open-Meteo weather, Wikipedia geo-landmarks &amp; TSP route...
              </motion.div>
            ) : activeTab === "itinerary" ? (
              <motion.div
                key="itinerary"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
              >
                {itinerary.map((day) => (
                  <div
                    key={day.dayNumber}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-950/75 p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-teal-300">
                          DAY {day.dayNumber} · {day.date}
                        </span>
                        <span className="rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-amber-200">
                          {day.tempRange}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                        <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                        <span>
                          {day.weatherSummary} ({day.precipProb}% precip) · {day.totalRouteKm} km loop
                        </span>
                      </div>
                      <p className="mt-2 rounded-xl border border-teal-500/20 bg-teal-500/5 px-3 py-2 text-[11px] text-teal-100">
                        {day.advisory}
                      </p>

                      <div className="mt-4 space-y-3">
                        {day.stops.length === 0 ? (
                          <div className="text-xs text-slate-500">
                            Free exploration day — revisit favorite cafés or local markets.
                          </div>
                        ) : (
                          day.stops.map((stop, idx) => (
                            <div
                              key={stop.landmark.pageId}
                              className="rounded-xl border border-white/5 bg-[#090F22] p-3"
                            >
                              <div className="flex items-center justify-between font-mono text-[10px] text-amber-300">
                                <span>
                                  {idx + 1}. {stop.slot.toUpperCase()}
                                </span>
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Navigation className="h-3 w-3" /> {stop.legDistanceKm} km ·{" "}
                                  {stop.estTransitMin}m
                                </span>
                              </div>
                              <a
                                href={stop.landmark.wikiUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1 block text-sm font-semibold text-white hover:text-teal-300"
                              >
                                {stop.landmark.title}
                              </a>
                              <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                                {stop.landmark.extract}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </motion.div>
            ) : activeTab === "landmarks" ? (
              <motion.div
                key="landmarks"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                {landmarks.map((lm) => (
                  <a
                    key={lm.pageId}
                    href={lm.wikiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="group overflow-hidden rounded-2xl border border-white/10 bg-slate-950/75 transition hover:border-teal-400/50"
                  >
                    {lm.thumbnailUrl ? (
                      <img
                        src={lm.thumbnailUrl}
                        alt={lm.title}
                        className="h-36 w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-36 items-center justify-center bg-gradient-to-br from-slate-900 to-teal-950/40 font-mono text-xs text-teal-300">
                        {lm.category}
                      </div>
                    )}
                    <div className="p-4">
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="text-amber-300">{lm.category}</span>
                        <span className="text-slate-400">{lm.distKm} km from center</span>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-white group-hover:text-teal-300">
                        {lm.title}
                      </h3>
                      <p className="mt-1 line-clamp-3 text-xs text-slate-400">{lm.extract}</p>
                    </div>
                  </a>
                ))}
              </motion.div>
            ) : (
              <motion.div
                key="budget"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="grid grid-cols-1 gap-5 lg:grid-cols-2"
              >
                {/* Live Currency & Budget Split */}
                <div className="rounded-2xl border border-white/10 bg-slate-950/75 p-5">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Live FX Budget Estimator
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Real-time European Central Bank rates via Frankfurter API
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-mono text-[10px] text-slate-400">HOME CURRENCY</label>
                      <select
                        value={baseCurrency}
                        onChange={(e) => setBaseCurrency(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
                      >
                        {["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD"].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-slate-400">LOCAL CURRENCY</label>
                      <select
                        value={targetCurrency}
                        onChange={(e) => setTargetCurrency(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-teal-300"
                      >
                        {["JPY", "EUR", "USD", "GBP", "CHF", "IDR", "ISK", "THB", "INR"].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-slate-400">DAILY BUDGET</label>
                      <input
                        type="number"
                        value={dailyBudgetBase}
                        onChange={(e) => setDailyBudgetBase(Math.max(0, Number(e.target.value)))}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-amber-200"
                      />
                    </div>
                  </div>

                  <div className="mt-5 rounded-2xl border border-teal-400/20 bg-teal-500/10 p-4">
                    <div className="font-mono text-xs text-slate-300">
                      Estimated {tripDays}-Day Total
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold text-white">
                      {totalTripBase.toLocaleString()} {baseCurrency}{" "}
                      <span className="text-teal-300">
                        ≈ {Math.round(totalTripTarget).toLocaleString()} {targetCurrency}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    {[
                      { label: "Stay & Boutique Lodging (45%)", pct: 0.45 },
                      { label: "Dining & Local Cafes (25%)", pct: 0.25 },
                      { label: "Transit & Inter-Stop Passes (15%)", pct: 0.15 },
                      { label: "Experiences & Tickets (15%)", pct: 0.15 },
                    ].map((row) => (
                      <div key={row.label} className="flex justify-between font-mono text-slate-300">
                        <span>{row.label}</span>
                        <span className="text-amber-200">
                          {Math.round(totalTripTarget * row.pct).toLocaleString()} {targetCurrency}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Weather-Calibrated Smart Packing Checklist */}
                <div className="rounded-2xl border border-white/10 bg-slate-950/75 p-5">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Weather-Calibrated Smart Packing
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Auto-generated from {destination.name}&apos;s live 7-day temperature, rain, UV
                    &amp; elevation ({destination.elevation ?? 0} m)
                  </p>
                  <div className="mt-4 space-y-2">
                    {packingList.map((item) => {
                      const done = Boolean(checkedPack[item]);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() =>
                            setCheckedPack((prev) => ({ ...prev, [item]: !prev[item] }))
                          }
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                            done
                              ? "border-teal-500/40 bg-teal-500/10 text-teal-200 line-through"
                              : "border-white/5 bg-[#090F22] text-slate-200 hover:border-white/20"
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              done ? "text-teal-400" : "text-slate-600"
                            }`}
                          />
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
        active
          ? "bg-white/15 text-white shadow-inner"
          : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
