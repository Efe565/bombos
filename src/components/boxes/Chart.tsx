import { useState } from "react";
import { useSize, type BoxProps } from "./shared.ts";

const fmt = (n: number) => new Intl.NumberFormat("tr", { maximumFractionDigits: 1 }).format(n);

/** Eksen için 1-2-5 adımlı yuvarlak değerler. Sütun boyu sıfırdan ölçülür; çizgide sıfır zorunlu değil, küçük değişimler görünsün. */
export function ticksFor(values: number[], count = 4, fromZero = true): number[] {
  const all = fromZero ? [0, ...values] : values;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const rough = (hi - lo || 1) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const first = Math.floor(lo / step);
  const last = Math.max(first + 1, Math.ceil(hi / step));
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

const PAD = { top: 18, right: 6, bottom: 20, left: 34 };

export function Chart({ def }: BoxProps<"chart">) {
  const { ref, width, height } = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { data, unit, chartKind } = def;
  const withUnit = (n: number) => `${fmt(n)}${unit === "%" ? "%" : unit && ` ${unit}`}`;

  const ticks = ticksFor(data.map((d) => d.value), height < 130 ? 2 : 4, chartKind === "bar");
  const min = ticks[0]!;
  const max = ticks[ticks.length - 1]!;
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = Math.max(0, height - PAD.top - PAD.bottom);
  const band = innerW / data.length;
  const x = (i: number) => PAD.left + band * (i + 0.5);
  const y = (v: number) => PAD.top + innerH * (1 - (v - min) / (max - min));
  const barW = Math.min(24, band - 2);
  const longest = Math.max(...data.map((d) => d.label.length));
  const every = Math.max(1, Math.ceil((longest * 6.6 + 8) / Math.max(1, band)));
  const labelAll = chartKind === "bar" && data.length <= 8 && band >= 30;
  const active = hover === null ? null : data[hover];

  /** Veri ucu yuvarlak, taban düz sütun. */
  const bar = (v: number, i: number) => {
    const top = y(v);
    const zero = y(0);
    const r = Math.min(4, barW / 2, Math.abs(zero - top));
    const dir = v >= 0 ? 1 : -1;
    const l = x(i) - barW / 2;
    return `M${l} ${zero}V${top + r * dir}Q${l} ${top} ${l + r} ${top}H${l + barW - r}Q${l + barW} ${top} ${l + barW} ${top + r * dir}V${zero}Z`;
  };

  return (
    <div className="chart" ref={ref}>
      {innerW > 0 && innerH > 0 && (
        <svg width={width} height={height} aria-hidden="true" onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? "axis" : "grid"} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="tick" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">{fmt(t)}</text>
            </g>
          ))}
          {chartKind === "bar" && data.map((d, i) => <path key={i} className="mark" data-dim={hover !== null && hover !== i} d={bar(d.value, i)} />)}
          {chartKind === "line" && (
            <>
              {hover !== null && <line className="cross" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} />}
              <polyline className="line" points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} />
              <circle className="dot" r={5} cx={x(hover ?? data.length - 1)} cy={y(data[hover ?? data.length - 1]!.value)} />
              {hover === null && (
                <text className="value" x={x(data.length - 1)} y={y(data[data.length - 1]!.value) - 10} textAnchor="middle">{fmt(data[data.length - 1]!.value)}</text>
              )}
            </>
          )}
          {data.map((d, i) => (
            <g key={i}>
              {labelAll && <text className="value" x={x(i)} y={d.value >= 0 ? y(d.value) - 5 : y(d.value) + 13} textAnchor="middle">{fmt(d.value)}</text>}
              {i % every === 0 && <text className="tick" x={x(i)} y={height - 5} textAnchor="middle">{d.label}</text>}
              <rect x={PAD.left + band * i} y={0} width={band} height={height} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
            </g>
          ))}
        </svg>
      )}
      <p className="unit" aria-hidden="true">{active ? <><b>{withUnit(active.value)}</b> {active.label}</> : unit}</p>
      <table className="visually-hidden">
        <caption>{def.title}</caption>
        <tbody>{data.map((d, i) => <tr key={i}><th scope="row">{d.label}</th><td>{withUnit(d.value)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
