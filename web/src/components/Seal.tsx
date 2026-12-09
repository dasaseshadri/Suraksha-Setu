// The readiness seal: one ring segment per required document. Segments draw in one by one and the count
// ticks up; when every document is ready the seal turns paddy green and breathes twice. The app's signature moment.
import { useEffect, useRef, useState } from 'react';

type Props = { done: number; total: number; size?: number; label: string; caption?: string };

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useCountUp(target: number) {
  const [value, setValue] = useState(reducedMotion() ? target : 0);
  const from = useRef(reducedMotion() ? target : 0);
  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (start === target || reducedMotion()) {
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 750);
      setValue(Math.round(start + (target - start) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

export function Seal({ done, total, size = 168, label, caption }: Props) {
  const shown = useCountUp(done);
  const stroke = Math.max(8, size / 13);
  const c = size / 2;
  const r = c - stroke / 2 - 2;
  const n = Math.max(total, 1);
  const gap = total > 1 ? 9 : 0;
  const complete = total > 0 && done === total;
  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(c + r * Math.cos(rad)).toFixed(2)} ${(c + r * Math.sin(rad)).toFixed(2)}`;
  };
  const segments = Array.from({ length: n }, (_, i) => {
    const start = (i * 360) / n + gap / 2;
    const end = ((i + 1) * 360) / n - gap / 2;
    const sweep = end - start;
    const d =
      sweep >= 359.9
        ? `M ${polar(0)} A ${r} ${r} 0 1 1 ${polar(180)} A ${r} ${r} 0 1 1 ${polar(359.99)}`
        : `M ${polar(start)} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${polar(end)}`;
    return { d, filled: i < done };
  });
  const fillColor = complete ? 'var(--color-paddy)' : 'var(--color-turmeric)';

  return (
    <figure className="m-0 flex flex-col items-center" role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="block overflow-visible">
        <circle
          key={complete ? 'complete' : 'progress'}
          cx={c}
          cy={c}
          r={r - stroke * 1.1}
          className={complete ? 'seal-breathe' : undefined}
          style={{ fill: complete ? 'var(--color-paddy-soft)' : 'var(--color-turmeric-soft)', transition: 'fill 500ms ease' }}
        />
        {segments.map((s, i) => (
          <g key={i}>
            <path d={s.d} fill="none" strokeLinecap="round" strokeWidth={stroke * 0.55} style={{ stroke: 'var(--color-line)' }} />
            {s.filled && (
              <path
                key={`${i}-${complete}`}
                d={s.d}
                fill="none"
                strokeLinecap="round"
                strokeWidth={stroke}
                pathLength={1}
                className="seal-draw"
                style={{ stroke: fillColor, animationDelay: `${i * 110}ms`, transition: 'stroke 500ms ease' }}
              />
            )}
          </g>
        ))}
        <text
          x={c}
          y={c + size * 0.05}
          textAnchor="middle"
          className="tabular"
          style={{ font: `700 ${size * 0.26}px var(--font-display)`, fill: complete ? 'var(--color-paddy)' : 'var(--color-ink)' }}
        >
          {shown}/{total}
        </text>
      </svg>
      {caption && <figcaption className="mt-1 text-sm text-ink-3">{caption}</figcaption>}
    </figure>
  );
}
