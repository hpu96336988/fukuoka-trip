import {
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useWeather, type WeatherKind } from '../../hooks/useWeather';

function WeatherIcon({ kind, className = 'w-4 h-4' }: { kind: WeatherKind; className?: string }) {
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-[#C99A5B]`} />;
    case 'partly':
      return <CloudSun className={`${className} text-net-blue`} />;
    case 'rain':
      return <CloudRain className={`${className} text-net-blue`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-terracotta-ink`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-sea-ink`} />;
    default:
      return <Cloud className={`${className} text-sea-ink`} />;
  }
}

function formatDayLabel(isoDate: string, idx: number): string {
  if (idx === 0) return '今日';
  const d = new Date(`${isoDate}T00:00:00`);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  return `${d.getMonth() + 1}/${d.getDate()} (${weekdays[d.getDay()]})`;
}

export function WeatherWidget() {
  const { today, days, loading } = useWeather();
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [expanded]);

  if (loading && !today) {
    return (
      <div className="inline-flex items-center gap-2 bg-white/92 backdrop-blur px-3 py-1.5 rounded-full shadow-card border border-sea-foam/60 text-xs text-sand-ink">
        福岡天氣載入中...
      </div>
    );
  }

  if (!today) return null;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-2 bg-white/95 backdrop-blur px-3 py-1.5 rounded-full shadow-card border border-sea-foam/70 text-xs text-rock-dark hover:bg-white transition tabular-nums"
      >
        <WeatherIcon kind={today.kind} className="w-4 h-4" />
        <span className="font-semibold text-net-blue">福岡</span>
        <span>
          {today.tempMin}°–{today.tempMax}°C
        </span>
        <span className="inline-flex items-center gap-0.5 text-sea-ink font-medium">
          <Droplets className="w-3 h-3" />
          {today.rainProb}%
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-sand-ink" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-sand-ink" />
        )}
      </button>

      {expanded && (
        <div className="absolute left-0 top-full mt-2 w-72 bg-white/98 backdrop-blur-md rounded-2xl p-3.5 shadow-float border border-sea-foam/70 z-40 animate-pop-in">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold text-rock-dark">福岡未來 5 日預報</span>
            <span className="text-[11px] text-sand-ink">Open-Meteo</span>
          </div>
          <div className="space-y-1.5 tabular-nums">
            {days.map((day, idx) => (
              <div
                key={day.date}
                className={`flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl ${
                  idx === 0 ? 'bg-sea-foam/55 font-medium' : 'bg-canvas'
                }`}
              >
                <span className="w-20 text-rock-dark">{formatDayLabel(day.date, idx)}</span>
                <span className="flex items-center gap-1.5 text-sand-ink flex-1 min-w-0">
                  <WeatherIcon kind={day.kind} className="w-4 h-4 shrink-0" />
                  <span className="truncate">{day.label}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-sea-ink w-11 justify-end">
                  <Droplets className="w-3 h-3" />
                  {day.rainProb}%
                </span>
                <span className="w-16 text-right font-semibold text-rock-dark">
                  {day.tempMin}°/{day.tempMax}°
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
