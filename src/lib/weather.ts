/** Open-Meteo: anahtarsız ve ücretsiz. Şehir adını konuma çevirir, sonra tahmini alır. */
export type Sky = "sun" | "partly" | "cloud" | "fog" | "rain" | "snow" | "storm";
export type Forecast = {
  place: string;
  temp: number;
  feels: number;
  code: number;
  days: { date: string; code: number; max: number; min: number }[];
};

export function describe(code: number): { sky: Sky; text: string } {
  if (code === 0) return { sky: "sun", text: "Açık" };
  if (code <= 2) return { sky: "partly", text: "Parçalı bulutlu" };
  if (code === 3) return { sky: "cloud", text: "Bulutlu" };
  if (code <= 48) return { sky: "fog", text: "Sisli" };
  if (code <= 57) return { sky: "rain", text: "Çiseleyen yağmur" };
  if (code <= 67) return { sky: "rain", text: "Yağmurlu" };
  if (code <= 77) return { sky: "snow", text: "Karlı" };
  if (code <= 82) return { sky: "rain", text: "Sağanak yağışlı" };
  if (code <= 86) return { sky: "snow", text: "Kar sağanağı" };
  return { sky: "storm", text: "Fırtınalı" };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const cache = new Map<string, { at: number; value: Promise<Forecast> }>();
const FRESH_MS = 15 * 60_000;

async function load(city: string): Promise<Forecast> {
  const geo = (await getJson(
    `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: city, count: "1", language: "tr", format: "json" })}`,
  )) as { results?: { name: string; latitude: number; longitude: number }[] };
  const spot = geo.results?.[0];
  if (!spot) throw new Error(`“${city}” adında bir yer bulunamadı.`, { cause: "unknown-city" });
  const f = (await getJson(
    `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
      latitude: String(spot.latitude),
      longitude: String(spot.longitude),
      current: "temperature_2m,apparent_temperature,weather_code",
      daily: "weather_code,temperature_2m_max,temperature_2m_min",
      timezone: "auto",
      forecast_days: "5",
    })}`,
  )) as {
    current: { temperature_2m: number; apparent_temperature: number; weather_code: number };
    daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] };
  };
  return {
    place: spot.name,
    temp: Math.round(f.current.temperature_2m),
    feels: Math.round(f.current.apparent_temperature),
    code: f.current.weather_code,
    days: f.daily.time.map((date, i) => ({
      date,
      code: f.daily.weather_code[i]!,
      max: Math.round(f.daily.temperature_2m_max[i]!),
      min: Math.round(f.daily.temperature_2m_min[i]!),
    })),
  };
}

export function getForecast(city: string): Promise<Forecast> {
  const key = city.toLocaleLowerCase("tr");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.value;
  const value = load(city);
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}
