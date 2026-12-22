import { useEffect, useState } from "react";
import { describe, getForecast, type Forecast, type Sky } from "../../lib/weather.ts";
import type { BoxProps } from "./shared.ts";

const CLOUD = "M7 18.5h9.5a3.75 3.75 0 0 0 .4-7.48A5.5 5.5 0 0 0 6.4 11.6 3.5 3.5 0 0 0 7 18.5Z";
const HIGH_CLOUD = "M7 15h9.5a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 8.3 3.4 3.4 0 0 0 7 15Z";
const PATHS: Record<Sky, string[]> = {
  sun: ["M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z", "M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2 19 19M5 19l1.8-1.8M17.2 6.8 19 5"],
  partly: [CLOUD, "M8.2 8.2A3.6 3.6 0 0 1 14.6 6M10.5 1.8v1.6M4.6 4.2l1.1 1.1M3 9.6h1.6"],
  cloud: [CLOUD],
  fog: ["M4 8h13M7 12h13M4 16h11"],
  rain: [HIGH_CLOUD, "M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"],
  snow: [HIGH_CLOUD, "M8 19v.01M12 18v.01M16 19v.01M10 21.5v.01M14 21.5v.01"],
  storm: [HIGH_CLOUD, "M12.5 16.5 10 20h3.5L11 23"],
};
const Icon = ({ code }: { code: number }) => {
  const { sky, text } = describe(code);
  return (
    <svg className="sky" viewBox="0 0 24 24" role="img" aria-label={text}>
      {PATHS[sky].map((d) => <path key={d} d={d} />)}
    </svg>
  );
};

export function Weather({ def }: BoxProps<"weather">) {
  const [state, setState] = useState<{ data?: Forecast; error?: string }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    const refresh = () =>
      getForecast(def.city).then(
        (data) => alive && setState({ data }),
        (error: Error) => alive && setState({ error: error.cause === "unknown-city" ? error.message : "Hava durumu alınamadı." }),
      );
    setState({});
    void refresh();
    const id = setInterval(refresh, 15 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [def.city, attempt]);

  if (state.error)
    return (
      <div className="weather">
        <p>{state.error}</p>
        <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Yeniden dene</button>
      </div>
    );
  if (!state.data) return <p className="muted">{def.city} için hava durumu alınıyor…</p>;
  const { data } = state;
  return (
    <div className="weather">
      <div className="now">
        <p className="figure">{data.temp}°</p>
        <p className="sub">{describe(data.code).text}<br />Hissedilen {data.feels}°</p>
        <Icon code={data.code} />
      </div>
      <ol>
        {data.days.slice(0, def.days).map((d, i) => (
          <li key={d.date}>
            <span>{i === 0 ? "Bugün" : new Intl.DateTimeFormat("tr", { weekday: "short" }).format(new Date(`${d.date}T12:00`))}</span>
            <Icon code={d.code} />
            <span>{d.max}° <small>{d.min}°</small></span>
          </li>
        ))}
      </ol>
      <a className="credit" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>
    </div>
  );
}
