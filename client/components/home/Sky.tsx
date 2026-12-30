import { useId } from "react";
import { createHeartStars } from "@/components/door/night-sky";
import { cn } from "@/lib/utils";

/** The same scattered stars every time, so the sky doesn't jump when the page redraws. */
function scatter(count: number, seed: number) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({
    x: random() * 100,
    y: random() ** 1.35 * 100,
    size: 0.7 + random() ** 5 * 2,
    alpha: 0.25 + random() * 0.65,
    delay: random() * 6,
    color: random() > 0.78 ? "#ffb9b0" : "#fff4ec",
  }));
}
const STARS = scatter(150, 77);
/** Each moving star costs the phone a layer of its own, so only the big ones twinkle. */
const TWINKLES = 1.25;

export function Stars({
  count = STARS.length,
  clearMiddle = false,
  className,
}: {
  count?: number;
  /** None behind the words, where they look like stray full stops. */
  clearMiddle?: boolean;
  className?: string;
}) {
  const stars = STARS.slice(0, count).filter((star) => !(clearMiddle && star.x < 80 && star.y > 14 && star.y < 78));
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {stars.map((star, i) => (
        <span
          key={i}
          className={cn("absolute rounded-full", star.size > TWINKLES && "twinkling")}
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: star.size,
            height: star.size,
            background: star.color,
            opacity: star.alpha,
            boxShadow: star.size > 1.7 ? "0 0 6px 1px rgba(255,214,206,.55)" : undefined,
            animationDelay: `-${star.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

const HEART_STARS = createHeartStars();
const HEART_LINES = [
  ...HEART_STARS.flatMap((star) => (star.from === null ? [] : [[HEART_STARS[star.from], star]])),
  // The dip has a line arriving from each side.
  [HEART_STARS[HEART_STARS.length - 3], HEART_STARS[HEART_STARS.length - 1]],
];

/** The heart she drew with the password, still up there. */
export function HeartInTheSky({ className }: { className?: string }) {
  const light = useId();
  return (
    <svg viewBox="-0.62 -0.6 1.24 1.2" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={light}>
          <stop offset="0" stopColor="#fff" />
          <stop offset=".22" stopColor="#ffd9d6" stopOpacity=".9" />
          <stop offset=".5" stopColor="#ff9aa6" stopOpacity=".28" />
          <stop offset="1" stopColor="#ff9aa6" stopOpacity="0" />
        </radialGradient>
      </defs>
      {HEART_LINES.map(([a, b], i) => (
        <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f8a8ae" strokeOpacity=".42" strokeWidth=".0032" />
      ))}
      {HEART_STARS.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={i % 3 ? 0.02 : 0.0275} fill={`url(#${light})`} />
      ))}
    </svg>
  );
}

const HIM =
  "M72 124C70 102 70 84 77 75c5-6.500 13-8.500 19.500-11.500 1.800-1 2-3 1.300-5.500C92 54.500 88.500 49 88 42.500c-2.300.2-3.400-2-3.500-4.500-.1-2.600.8-4.300 2.600-4C87 22.500 93.500 14.500 103.500 15c10 .4 16 8.500 15.300 19.500 1.900-.1 2.600 1.700 2.200 4.200-.4 2.500-1.700 4.500-3.900 4.200-1 6-4.500 11-9.600 14-.9 2.600-.6 4.600 1.400 5.600 6.500 3 15.500 5 20.500 12 6.500 9.500 7.600 29.500 7.600 49.500Z";
const HER = "M26 124c0-19 1.500-33 9-40.500C41 77.500 49 76 60 76s19 2.500 24.500 9C90 92 91 107 91 124Z";
const HER_HAIR =
  "M72 33c-9.500-4.500-20.500-.5-24.500 9-3 7.200-1.200 13.500-3.200 21-1.900 7-6.300 11.500-6.300 20 0 6.500 2.500 10.500 1.500 16 5-1 7.500-3.500 9-3 2.500.8 3 4.500 6.500 7 1.500-3.500 3.500-5.500 6-5.500 2.600 0 4.500 2 7.500 2.500-.5-4 1-6.500 3.500-10 4-5.600 4.500-12 3.500-19-.9-6.200.8-10.500 2.500-16.500C81 44.500 80 37 72 33Z";
const FINE_LINES = [
  "M64 36c-7 8-6 18-9 29-2 8-7 14-6 25",
  "M68 37c-3 10 0 18-3 30-2 9-6 15-5 26",
  "M73 41c1 9-1 16-2 25-1 9 0 14-3 22",
  "M91 47c4 6 20 6.500 25 .5",
];

/** Two people on the grass, seen from behind, lit by the screen in front of them. */
export function TheTwoOfUs({ className }: { className?: string }) {
  const light = useId();
  return (
    <svg viewBox="0 0 164 124" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={light} gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="104">
          <stop offset="0" stopColor="#ffe0d4" />
          <stop offset=".4" stopColor="#f9a0a8" stopOpacity=".55" />
          <stop offset="1" stopColor="#f58f9b" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="#0d090a" stroke={`url(#${light})`} strokeWidth="1.3" strokeLinejoin="round">
        <path d={HIM} />
        <path d={HER} />
        <path d={HER_HAIR} />
        {FINE_LINES.map((d) => (
          <path key={d} d={d} fill="none" strokeWidth=".7" strokeOpacity=".45" />
        ))}
      </g>
    </svg>
  );
}
