const two = (n: number) => String(n).padStart(2, "0");

/** Yerel saatle `YYYY-AA-GGTSS:DD`. toISOString() UTC verdiği için kullanılmaz. */
export function toLocalIso(d: Date): string {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function splitDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60 };
}

export const pad = two;
