import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { ChevronRight, ChevronLeft, Camera, X, Check } from 'lucide-react';
import { useApp } from '../state';
import type { Status } from '../logic';

export function cx(...c: (string | false | null | undefined)[]) { return c.filter(Boolean).join(' '); }

/* ---------- Estrutura de tela ---------- */

export function Page({ title, subtitle, action, back, children, className }: {
  title: string; subtitle?: ReactNode; action?: ReactNode; back?: boolean; children: ReactNode; className?: string;
}) {
  const { pop } = useApp();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  return (
    <div className={cx('page', className)}>
      <div className={cx('topbar', scrolled && 'topbar--solid')}>
        <div className="topbar__side">
          {back && <button className="icon-btn back-btn" onClick={pop} aria-label="Voltar"><ChevronLeft size={26} /></button>}
        </div>
        <div className={cx('topbar__title', scrolled && 'show')}>{title}</div>
        <div className="topbar__side topbar__side--right">{action}</div>
      </div>
      <header className="page__head">
        <h1>{title}</h1>
        {subtitle && <p className="page__sub">{subtitle}</p>}
      </header>
      {children}
    </div>
  );
}

export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('section', className)}>
      {(title || action) && (
        <div className="section__head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ children, className, onClick, style }: { children: ReactNode; className?: string; onClick?: () => void; style?: CSSProperties }) {
  return onClick
    ? <button className={cx('card card--tap', className)} onClick={onClick} style={style}>{children}</button>
    : <div className={cx('card', className)} style={style}>{children}</div>;
}

export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('list', className)}>{children}</div>;
}

export function Row({ icon, iconColor, title, subtitle, value, valueSub, onClick, chevron = true, children }: {
  icon?: ReactNode; iconColor?: string; title: ReactNode; subtitle?: ReactNode; value?: ReactNode; valueSub?: ReactNode;
  onClick?: () => void; chevron?: boolean; children?: ReactNode;
}) {
  const inner = (
    <>
      {icon && <span className="row__icon" style={iconColor ? { '--c': iconColor } as CSSProperties : undefined}>{icon}</span>}
      <span className="row__main">
        <span className="row__title">{title}</span>
        {subtitle && <span className="row__sub">{subtitle}</span>}
        {children}
      </span>
      {(value || valueSub) && (
        <span className="row__value">
          {value && <span className="row__value-main">{value}</span>}
          {valueSub && <span className="row__value-sub">{valueSub}</span>}
        </span>
      )}
      {onClick && chevron && <ChevronRight size={18} className="row__chev" />}
    </>
  );
  return onClick ? <button className="row row--tap" onClick={onClick}>{inner}</button> : <div className="row">{inner}</div>;
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty__icon">{icon}</div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Button({ children, variant = 'primary', onClick, type = 'button', disabled, block, small, icon }: {
  children: ReactNode; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; onClick?: () => void; type?: 'button' | 'submit';
  disabled?: boolean; block?: boolean; small?: boolean; icon?: ReactNode;
}) {
  return (
    <button type={type} className={cx('btn', `btn--${variant}`, block && 'btn--block', small && 'btn--small')} onClick={onClick} disabled={disabled}>
      {icon}{children}
    </button>
  );
}

const STATUS_LABEL: Record<Status, string> = { ok: 'Em dia', soon: 'Em breve', overdue: 'Atrasado', unknown: 'Sem registro' };
export function StatusPill({ status, label }: { status: Status; label?: string }) {
  return <span className={cx('pill', `pill--${status}`)}>{label ?? STATUS_LABEL[status]}</span>;
}

export function ProgressRing({ value, size = 44, stroke = 4, status = 'ok', children }: { value: number; size?: number; stroke?: number; status?: Status; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <span className={cx('ring', `ring--${status}`)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring__track" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} className="ring__bar" strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className="ring__inner">{children}</span>
    </span>
  );
}

export function Bar({ value, status = 'ok' }: { value: number; status?: Status }) {
  return <div className={cx('bar', `bar--${status}`)}><span style={{ width: `${Math.max(3, Math.min(100, value * 100))}%` }} /></div>;
}

/** Placa no padrão Mercosul. */
export function Plate({ plate, small }: { plate: string; small?: boolean }) {
  const p = (plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const text = p.length === 7 ? (/\d/.test(p[4]) ? `${p.slice(0, 3)}-${p.slice(3)}` : `${p.slice(0, 3)}${p.slice(3)}`) : p || 'SEM PLACA';
  return (
    <span className={cx('plate', small && 'plate--small')}>
      <span className="plate__band"><span>BRASIL</span><i className="plate__flag" /></span>
      <span className="plate__text">{text}</span>
    </span>
  );
}

/* ---------- Formulários ---------- */

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('field', className)}>
      <span className="field__label">{label}</span>
      {children}
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}

export function Input({ value, onChange, placeholder, type = 'text', inputMode, suffix, prefix, autoFocus, maxLength }: {
  value: string | number; onChange: (v: string) => void; placeholder?: string; type?: string;
  inputMode?: 'decimal' | 'numeric' | 'text'; suffix?: string; prefix?: string; autoFocus?: boolean; maxLength?: number;
}) {
  return (
    <span className="input">
      {prefix && <span className="input__affix">{prefix}</span>}
      <input value={value} type={type} inputMode={inputMode} placeholder={placeholder} autoFocus={autoFocus} maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)} enterKeyHint="done" />
      {suffix && <span className="input__affix">{suffix}</span>}
    </span>
  );
}

export function TextArea({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <span className="input input--area"><textarea value={value} placeholder={placeholder} rows={3} onChange={(e) => onChange(e.target.value)} /></span>;
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="seg" style={{ '--n': options.length, '--i': idx } as CSSProperties}>
      <span className="seg__thumb" />
      {options.map((o) => (
        <button type="button" key={o.value} className={cx('seg__opt', o.value === value && 'on')} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, sub }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode }) {
  return (
    <button type="button" className="toggle-row" onClick={() => onChange(!checked)}>
      <span className="toggle-row__text"><span>{label}</span>{sub && <small>{sub}</small>}</span>
      <span className={cx('switch', checked && 'on')}><span /></span>
    </button>
  );
}

export function Chips({ options, value, onChange }: { options: { value: string; label: string; icon?: ReactNode }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button type="button" key={o.value} className={cx('chip', on && 'on')}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}>
            {on ? <Check size={14} /> : o.icon}{o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Reduz a foto para caber bem no IndexedDB. */
export async function compressImage(file: File, max = 1400, quality = 0.78): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Photos({ value, onChange, max = 4, label = 'Adicionar foto' }: { value: string[]; onChange: (v: string[]) => void; max?: number; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<string | null>(null);
  return (
    <div className="photos">
      {view && <PhotoViewer src={view} close={() => setView(null)} />}
      {value.map((src, i) => (
        <span key={i} className="photo">
          <img src={src} alt="" onClick={() => setView(src)} />
          <button type="button" className="photo__x" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label="Remover"><X size={14} /></button>
        </span>
      ))}
      {value.length < max && (
        <button type="button" className="photo photo--add" onClick={() => ref.current?.click()}>
          <Camera size={20} /><span>{label}</span>
        </button>
      )}
      <input ref={ref} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) onChange([...value, await compressImage(f)]);
      }} />
    </div>
  );
}

export function PhotoViewer({ src, close }: { src: string; close: () => void }) {
  return (
    <div className="viewer" onClick={close}>
      <img src={src} alt="" />
    </div>
  );
}

/* ---------- Folha (bottom sheet) ---------- */

export function SheetForm({ title, onSave, saveLabel = 'Salvar', children, canSave = true, onDelete }: {
  title: string; onSave?: () => void | Promise<void>; saveLabel?: string; children: ReactNode; canSave?: boolean; onDelete?: () => void;
}) {
  const { closeSheet } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <form className="sheet-form" onSubmit={async (e) => {
      e.preventDefault();
      if (!onSave || !canSave || busy) return;
      setBusy(true);
      try { await onSave(); } finally { setBusy(false); }
    }}>
      <div className="sheet__header">
        <button type="button" className="link-btn" onClick={closeSheet}>Cancelar</button>
        <strong>{title}</strong>
        {onSave ? <button type="submit" className="link-btn link-btn--strong" disabled={!canSave || busy}>{saveLabel}</button> : <span />}
      </div>
      <div className="sheet__body">
        {children}
        {onDelete && <button type="button" className="btn btn--danger-ghost btn--block" onClick={onDelete}>Excluir</button>}
      </div>
    </form>
  );
}
