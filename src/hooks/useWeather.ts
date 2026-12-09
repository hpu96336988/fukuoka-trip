import { useEffect, useState } from 'react';

const WEATHER_API_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=33.5902&longitude=130.4017&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo';

const WEATHER_STORAGE_KEY = 'fukuoka_trip_weather_v1';

export type WeatherKind = 'sun' | 'partly' | 'cloud' | 'rain' | 'storm' | 'snow';

export interface DailyForecast {
  date: string;
  weatherCode: number;
  label: string;
  kind: WeatherKind;
  tempMax: number;
  tempMin: number;
  rainProb: number;
}

interface StoredWeather {
  days: DailyForecast[];
  fetchedAt: number;
}

export function describeWmoCode(code: number): { label: string; kind: WeatherKind } {
  if (code === 0) return { label: '晴朗', kind: 'sun' };
  if (code === 1 || code === 2) return { label: '晴時多雲', kind: 'partly' };
  if (code === 3 || code === 45 || code === 48) return { label: '陰天多雲', kind: 'cloud' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: '有雨', kind: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: '降雪', kind: 'snow' };
  }
  if (code >= 95) return { label: '雷雨', kind: 'storm' };
  return { label: '多雲', kind: 'cloud' };
}

function loadCachedWeather(): StoredWeather | null {
  try {
    const raw = localStorage.getItem(WEATHER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredWeather;
    if (Array.isArray(parsed.days) && parsed.days.length > 0) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function useWeather() {
  const [initialCache] = useState<StoredWeather | null>(() => loadCachedWeather());
  const [days, setDays] = useState<DailyForecast[]>(() => initialCache?.days ?? []);
  const [loading, setLoading] = useState<boolean>(() => !initialCache);
  const [isCached, setIsCached] = useState<boolean>(() => Boolean(initialCache));

  useEffect(() => {
    let active = true;

    async function fetchWeather() {
      try {
        const res = await fetch(WEATHER_API_URL);
        if (!res.ok) throw new Error('Weather API failed');
        const json = (await res.json()) as {
          daily?: {
            time: string[];
            weathercode: number[];
            temperature_2m_max: number[];
            temperature_2m_min: number[];
            precipitation_probability_max: number[];
          };
        };
        if (!json.daily || !active) return;

        const parsed: DailyForecast[] = json.daily.time.slice(0, 5).map((date, idx) => {
          const code = json.daily!.weathercode[idx] ?? 3;
          const desc = describeWmoCode(code);
          return {
            date,
            weatherCode: code,
            label: desc.label,
            kind: desc.kind,
            tempMax: Math.round(json.daily!.temperature_2m_max[idx] ?? 0),
            tempMin: Math.round(json.daily!.temperature_2m_min[idx] ?? 0),
            rainProb: Math.round(json.daily!.precipitation_probability_max[idx] ?? 0),
          };
        });

        setDays(parsed);
        setIsCached(false);
        try {
          localStorage.setItem(
            WEATHER_STORAGE_KEY,
            JSON.stringify({ days: parsed, fetchedAt: Date.now() })
          );
        } catch {
          // ignore
        }
      } catch {
        // Keep cached weather when offline
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchWeather();
    return () => {
      active = false;
    };
  }, []);

  return {
    today: days[0] ?? null,
    days,
    loading,
    isCached,
  };
}
