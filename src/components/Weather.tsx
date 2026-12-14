import { weatherLabel, type DayWeather, type WeatherIcon as Icon } from "../../shared/weather";
import { formatDay } from "../lib/dates";

/** Simple line icons in the brand colours: sun in tangerine, rain in a soft blue-lilac. */
export function WeatherIcon({ icon, className = "h-7 w-7" }: { icon: Icon; className?: string }) {
  const sun = <circle cx="12" cy="12" r="4.2" fill="#FFC08F" stroke="#E07A2E" strokeWidth="1.6" />;
  const rays = (
    <g stroke="#E07A2E" strokeWidth="1.6" strokeLinecap="round">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line key={a} x1="12" y1="3" x2="12" y2="5.2" transform={`rotate(${a} 12 12)`} />
      ))}
    </g>
  );
  const cloud = (dx = 0, dy = 0) => (
    <path
      transform={`translate(${dx} ${dy})`}
      d="M7.5 19h9.2a3.8 3.8 0 0 0 .4-7.6 5.2 5.2 0 0 0-10-.9A4.3 4.3 0 0 0 7.5 19Z"
      fill="#FFFFFF"
      stroke="#3F414E"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  );
  const drops = (n: number) => (
    <g stroke="#5B6FD1" strokeWidth="1.6" strokeLinecap="round">
      {Array.from({ length: n }, (_, i) => (
        <line key={i} x1={8 + i * 4} y1="20.5" x2={7 + i * 4} y2="23" />
      ))}
    </g>
  );
  let body;
  switch (icon) {
    case "sun":
      body = (
        <>
          {rays}
          {sun}
        </>
      );
      break;
    case "partly":
      body = (
        <>
          <g transform="translate(-3 -3) scale(0.85)">
            {rays}
            {sun}
          </g>
          {cloud(1.5, 1)}
        </>
      );
      break;
    case "cloud":
      body = cloud(0, -1);
      break;
    case "fog":
      body = (
        <>
          {cloud(0, -3)}
          <g stroke="#6A6C7A" strokeWidth="1.6" strokeLinecap="round">
            <line x1="5" y1="19.5" x2="19" y2="19.5" />
            <line x1="7" y1="22.5" x2="17" y2="22.5" />
          </g>
        </>
      );
      break;
    case "drizzle":
      body = (
        <>
          {cloud(0, -3)}
          {drops(2)}
        </>
      );
      break;
    case "rain":
      body = (
        <>
          {cloud(0, -3)}
          {drops(3)}
        </>
      );
      break;
    case "snow":
      body = (
        <>
          {cloud(0, -3)}
          <g fill="#5B6FD1">
            <circle cx="8" cy="21.5" r="1.1" />
            <circle cx="12" cy="22.5" r="1.1" />
            <circle cx="16" cy="21.5" r="1.1" />
          </g>
        </>
      );
      break;
    case "storm":
      body = (
        <>
          {cloud(0, -3)}
          <path d="m12.5 17-2 3.5h3l-2 3.5" fill="none" stroke="#E07A2E" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      break;
  }
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 overflow-visible ${className}`} aria-hidden>
      {body}
    </svg>
  );
}

/** One sentence for screen readers and tooltips. */
export function describeWeather(w: DayWeather): string {
  const where = w.place ? ` in ${w.place}` : "";
  if (w.status === "later") return `Forecast${where} shows from ${formatDay(w.from)}`;
  const { label } = weatherLabel(w.code);
  const rain = w.rainChance != null ? `, ${w.rainChance}% chance of rain` : w.rainMm ? `, ${w.rainMm} mm of rain` : "";
  return `${w.kind === "recorded" ? "Recorded" : "Forecast"}${where}: ${label}, high ${w.max}°, low ${w.min}°${rain}`;
}

/** Shown beside the date on the single-day page. */
export function DayWeatherBadge({ weather }: { weather: DayWeather | undefined }) {
  if (!weather) return null;
  const text = describeWeather(weather);
  if (weather.status === "later") {
    return (
      <p className="min-w-0 text-right text-xs font-semibold leading-snug text-muted" title={text}>
        Forecast from
        <br />
        <span className="tabular-nums">{formatDay(weather.from)}</span>
      </p>
    );
  }
  const { label, icon } = weatherLabel(weather.code);
  const showRain = weather.rainChance != null && weather.rainChance >= 20;
  const rain = showRain ? `${weather.rainChance}% rain` : null;
  return (
    <div role="img" aria-label={text} title={text} className="flex min-w-0 items-center gap-2 rounded-2xl bg-butter/70 py-1.5 pl-2 pr-3">
      <WeatherIcon icon={icon} className="h-8 w-8" />
      <div className="min-w-0 leading-tight">
        <p className="whitespace-nowrap font-mono tabular-nums">
          <span className="text-lg font-extrabold">{weather.max}°</span>
          <span className="ml-1 text-sm font-semibold text-muted">{weather.min}°</span>
        </p>
        {/* Phones have room for one detail: rain if it's likely, otherwise where. */}
        <p className="max-w-[9rem] truncate text-xs font-semibold text-muted sm:hidden">
          {rain ? <span className="text-[#3B4AA0]">{rain}</span> : weather.place || label}
        </p>
        <p className="hidden max-w-[16rem] truncate text-xs font-semibold text-muted sm:block">
          {[label, weather.place].filter(Boolean).join(" · ")}
          {rain && <span className="text-[#3B4AA0]"> · {rain}</span>}
        </p>
      </div>
    </div>
  );
}

/** Compact weather under the "Day N" pill in the overview's day tabs. */
export function TabWeather({ weather }: { weather: DayWeather | undefined }) {
  if (!weather || weather.status !== "ok") return null;
  const { icon } = weatherLabel(weather.code);
  const text = describeWeather(weather);
  return (
    <div role="img" aria-label={text} title={text} className="mt-2 flex flex-col items-center leading-none">
      <WeatherIcon icon={icon} className="h-6 w-6" />
      <span className="mt-1 whitespace-nowrap font-mono text-xs font-extrabold tabular-nums">
        {weather.max}°<span className="font-semibold opacity-75">/{weather.min}°</span>
      </span>
      {weather.rainChance != null && weather.rainChance >= 20 && (
        <span className="mt-1 text-[0.65rem] font-bold tabular-nums">{weather.rainChance}% rain</span>
      )}
    </div>
  );
}

/** Open-Meteo's data is CC BY 4.0, so credit it wherever weather shows. */
export function WeatherCredit() {
  return (
    <p className="text-center text-xs text-muted">
      Weather by{" "}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
        Open-Meteo.com
      </a>
    </p>
  );
}
