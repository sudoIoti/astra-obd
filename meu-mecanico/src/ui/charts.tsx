import { useState } from 'react';
import type React from 'react';
import { CATEGORY_BY_KEY } from '../catalog';
import { monthLabel, money, money0, dec } from '../format';

/** Barras empilhadas por categoria, uma por mês. */
export function MonthBars({ data, height = 150 }: { data: { month: string; total: number; byCat: Record<string, number> }[]; height?: number }) {
  const [sel, setSel] = useState<number>(data.length - 1);
  const max = Math.max(1, ...data.map((d) => d.total));
  const cur = data[sel];
  return (
    <div className="mbars">
      <div className="mbars__readout">
        <span>{cur ? monthLabel(cur.month, true) : ''}</span>
        <strong>{money(cur?.total ?? 0)}</strong>
      </div>
      <div className="mbars__plot" style={{ height }}>
        {data.map((d, i) => (
          <button key={d.month} className={'mbars__col' + (i === sel ? ' on' : '')} onClick={() => setSel(i)} aria-label={monthLabel(d.month, true)}>
            <span className="mbars__stack" style={{ height: `${(d.total / max) * 100}%` }}>
              {Object.entries(d.byCat).sort((a, b) => b[1] - a[1]).map(([cat, v]) => (
                <span key={cat} style={{ flexGrow: v, background: CATEGORY_BY_KEY[cat]?.color ?? '#888' }} />
              ))}
            </span>
            <span className="mbars__label">{monthLabel(d.month)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Rosca de categorias. */
export function Donut({ items, size = 150 }: { items: { category: string; amount: number }[]; size?: number }) {
  const total = items.reduce((a, i) => a + i.amount, 0);
  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={16} />
        {total > 0 && items.map((it) => {
          const len = (it.amount / total) * c;
          const gap = items.length > 1 ? Math.min(3, len / 3) : 0;
          const el = (
            <circle key={it.category} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={CATEGORY_BY_KEY[it.category]?.color ?? '#888'}
              strokeWidth={16} strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc}
              transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          acc += len;
          return el;
        })}
      </svg>
      <div className="donut__center">
        <small>Total</small>
        <strong>{money0(total)}</strong>
      </div>
    </div>
  );
}

/** Linha simples com área (consumo km/L). */
export function LineChart({ points, height = 140, color = 'var(--accent)', unit = 'km/L' }: {
  points: { label: string; value: number; color?: string }[]; height?: number; color?: string; unit?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  if (points.length < 2) return null;
  const w = 320;
  const pad = 10;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals) * 0.92;
  const max = Math.max(...vals) * 1.05;
  const x = (i: number) => pad + (i * (w - pad * 2)) / (points.length - 1);
  const y = (v: number) => height - 18 - ((v - min) / (max - min || 1)) * (height - 36);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1)},${height} L${x(0)},${height} Z`;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const s = sel ?? points.length - 1;
  return (
    <div className="line">
      <div className="line__readout"><span>{points[s].label}</span><strong>{dec(points[s].value)} {unit}</strong></div>
      <div className="line__plot" style={{ height }}>
        <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" style={{ height }}>
          <defs>
            <linearGradient id="lg" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.35" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1={pad} x2={w - pad} y1={y(avg)} y2={y(avg)} className="line__avg" vectorEffect="non-scaling-stroke" />
          <path d={area} fill="url(#lg)" />
          <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((p, i) => (
          <button key={i} className={'line__dot' + (i === s ? ' on' : '')} onClick={() => setSel(i)} aria-label={p.label}
            style={{ left: `${(x(i) / w) * 100}%`, top: y(p.value), '--c': p.color ?? color } as React.CSSProperties} />
        ))}
      </div>
      <div className="line__foot"><span>Média {dec(avg)} {unit}</span></div>
    </div>
  );
}

export function Legend({ items }: { items: { category: string; amount: number }[] }) {
  const total = items.reduce((a, i) => a + i.amount, 0) || 1;
  return (
    <div className="legend">
      {items.map((it) => {
        const c = CATEGORY_BY_KEY[it.category];
        return (
          <div key={it.category} className="legend__row">
            <i style={{ background: c?.color ?? '#888' }} />
            <span>{c?.label ?? it.category}</span>
            <small>{Math.round((it.amount / total) * 100)}%</small>
            <strong>{money0(it.amount)}</strong>
          </div>
        );
      })}
    </div>
  );
}
