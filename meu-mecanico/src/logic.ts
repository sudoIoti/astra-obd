// Cálculos puros (sem banco), testados em test/logic.test.ts.
import type { VehicleData, FuelLog, Service, Plan, CarDoc, Reminder } from './db';
import { SERVICE_BY_KEY, DOC_BY_KEY, FUEL_LABEL } from './catalog';

export const DAY = 86400000;

export function today(): string {
  return toISODate(new Date());
}
export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function addMonths(s: string, months: number): string {
  const d = parseDate(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISODate(d);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY);
}

/** Todos os pontos (data, km) conhecidos, em ordem. */
export function kmPoints(d: VehicleData): { date: string; km: number }[] {
  const pts: { date: string; km: number }[] = [];
  pts.push({ date: d.vehicle.createdAt.slice(0, 10), km: d.vehicle.initialKm });
  for (const r of d.odometer) pts.push({ date: r.date, km: r.km });
  for (const r of d.services) if (r.km) pts.push({ date: r.date, km: r.km });
  for (const r of d.fuel) if (r.km) pts.push({ date: r.date, km: r.km });
  for (const r of d.diags) if (r.km) pts.push({ date: r.date.slice(0, 10), km: r.km });
  return pts.filter((p) => p.km > 0 || p === pts[0]).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
}

export function currentKm(d: VehicleData): number {
  return kmPoints(d).reduce((m, p) => Math.max(m, p.km), 0);
}

/** Média de km rodados por dia (precisa de pelo menos 14 dias de histórico). */
export function kmPerDay(d: VehicleData): number | null {
  const pts = kmPoints(d).filter((p) => p.km > 0);
  if (pts.length < 2) return null;
  const first = pts[0];
  const last = pts.reduce((a, b) => (b.km >= a.km ? b : a));
  const days = daysBetween(first.date, last.date);
  if (days < 14 || last.km <= first.km) return null;
  return (last.km - first.km) / days;
}

export type Status = 'ok' | 'soon' | 'overdue' | 'unknown';

export interface PlanStatus {
  plan: Plan;
  label: string;
  short: string;
  icon: string;
  tip?: string;
  last?: Service;
  dueKm?: number;
  dueDate?: string;
  remainingKm?: number;
  remainingDays?: number;
  /** Data estimada considerando a média de km/dia. */
  estimatedDate?: string;
  progress: number;
  status: Status;
}

export function lastServiceFor(services: Service[], key: string): Service | undefined {
  return services
    .filter((s) => s.items.includes(key))
    .sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km)[0];
}

export function planStatus(d: VehicleData, plan: Plan, nowISO = today()): PlanStatus {
  const type = SERVICE_BY_KEY[plan.typeKey];
  const base = { plan, label: type?.label ?? plan.typeKey, short: type?.short ?? plan.typeKey, icon: type?.icon ?? 'wrench', tip: type?.tip };
  const last = lastServiceFor(d.services, plan.typeKey);
  if (!last) return { ...base, progress: 0, status: 'unknown' };
  const km = currentKm(d);
  const kpd = kmPerDay(d);
  const out: PlanStatus = { ...base, last, progress: 0, status: 'ok' };
  let soon = false;
  const estimates: string[] = [];
  if (plan.everyKm > 0 && last.km > 0) {
    out.dueKm = last.km + plan.everyKm;
    out.remainingKm = out.dueKm - km;
    out.progress = Math.max(out.progress, (km - last.km) / plan.everyKm);
    if (out.remainingKm <= Math.max(500, plan.everyKm * 0.1)) soon = true;
    if (kpd && kpd > 0) estimates.push(toISODate(new Date(parseDate(nowISO).getTime() + Math.max(0, out.remainingKm / kpd) * DAY)));
  }
  if (plan.everyMonths > 0) {
    out.dueDate = addMonths(last.date, plan.everyMonths);
    out.remainingDays = daysBetween(nowISO, out.dueDate);
    const total = Math.max(1, daysBetween(last.date, out.dueDate));
    out.progress = Math.max(out.progress, daysBetween(last.date, nowISO) / total);
    if (out.remainingDays <= 30) soon = true;
    estimates.push(out.dueDate);
  }
  if (estimates.length) out.estimatedDate = estimates.sort()[0];
  out.status = out.progress >= 1 || (out.remainingKm ?? 1) <= 0 || (out.remainingDays ?? 1) < 0 ? 'overdue' : soon ? 'soon' : 'ok';
  out.progress = Math.max(0, out.progress);
  return out;
}

const RANK: Record<Status, number> = { overdue: 0, soon: 1, ok: 2, unknown: 3 };

export function allPlanStatus(d: VehicleData, nowISO = today()): PlanStatus[] {
  return d.plans
    .filter((p) => p.enabled)
    .map((p) => planStatus(d, p, nowISO))
    .sort((a, b) => RANK[a.status] - RANK[b.status] || b.progress - a.progress);
}

/* ---------------- Combustível ---------------- */

export interface Segment { from: FuelLog; to: FuelLog; km: number; liters: number; cost: number; kmL: number; fuel: string; date: string }

/** Consumo entre tanques cheios (método tanque cheio a tanque cheio). */
export function fuelSegments(fuel: FuelLog[]): Segment[] {
  const logs = [...fuel].sort((a, b) => a.km - b.km || a.date.localeCompare(b.date));
  const out: Segment[] = [];
  let lastFull = -1;
  for (let i = 0; i < logs.length; i++) {
    if (!logs[i].full) continue;
    if (lastFull >= 0) {
      const part = logs.slice(lastFull + 1, i + 1);
      const km = logs[i].km - logs[lastFull].km;
      const liters = part.reduce((s, l) => s + l.liters, 0);
      const fuels = new Set(part.map((p) => p.fuel));
      if (km > 0 && liters > 0) {
        out.push({
          from: logs[lastFull], to: logs[i], km, liters, cost: part.reduce((s, l) => s + l.total, 0),
          kmL: km / liters, fuel: fuels.size === 1 ? [...fuels][0] : 'misto', date: logs[i].date,
        });
      }
    }
    lastFull = i;
  }
  return out;
}

export interface FuelStats {
  avgKmL: number | null;
  byFuel: Record<string, { kmL: number; km: number; liters: number; costPerKm: number }>;
  lastKmL: number | null;
  costPerKm: number | null;
  totalLiters: number;
  totalSpent: number;
  lastPrice: Record<string, number>;
}

export function fuelStats(fuel: FuelLog[]): FuelStats {
  const segs = fuelSegments(fuel);
  const sum = (f: (s: Segment) => number, list = segs) => list.reduce((a, s) => a + f(s), 0);
  const byFuel: FuelStats['byFuel'] = {};
  for (const kind of new Set(segs.map((s) => s.fuel))) {
    const list = segs.filter((s) => s.fuel === kind);
    const km = sum((s) => s.km, list);
    const liters = sum((s) => s.liters, list);
    byFuel[kind] = { kmL: km / liters, km, liters, costPerKm: sum((s) => s.cost, list) / km };
  }
  const km = sum((s) => s.km);
  const liters = sum((s) => s.liters);
  const sorted = [...fuel].sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  const lastPrice: Record<string, number> = {};
  for (const f of sorted) lastPrice[f.fuel] = f.pricePerL;
  return {
    avgKmL: liters ? km / liters : null,
    byFuel,
    lastKmL: segs.length ? segs[segs.length - 1].kmL : null,
    costPerKm: km ? sum((s) => s.cost) / km : null,
    totalLiters: fuel.reduce((a, f) => a + f.liters, 0),
    totalSpent: fuel.reduce((a, f) => a + f.total, 0),
    lastPrice,
  };
}

/**
 * Etanol compensa? Usa a relação real de consumo do carro quando houver dados
 * de etanol e gasolina; senão, a regra dos 70%.
 */
export function ethanolAdvice(priceE: number, priceG: number, stats?: FuelStats) {
  const e = stats?.byFuel.etanol?.kmL, g = stats?.byFuel.gasolina?.kmL;
  const threshold = e && g ? e / g : 0.7;
  const ratio = priceE / priceG;
  return {
    ratio,
    threshold,
    personal: Boolean(e && g),
    best: ratio <= threshold ? 'etanol' as const : 'gasolina' as const,
    savingPct: Math.abs(1 - ratio / threshold) * 100,
  };
}

/* ---------------- Gastos ---------------- */

export interface Spend { date: string; category: string; amount: number; label: string; ref: { table: string; id?: number } }

export function allSpending(d: VehicleData): Spend[] {
  const out: Spend[] = [];
  for (const f of d.fuel) out.push({ date: f.date, category: 'combustivel', amount: f.total, label: `${FUEL_LABEL[f.fuel] ?? f.fuel} · ${f.liters.toFixed(1).replace('.', ',')} L`, ref: { table: 'fuel', id: f.id } });
  for (const s of d.services) if (s.cost > 0) out.push({ date: s.date, category: 'manutencao', amount: s.cost, label: serviceTitle(s), ref: { table: 'services', id: s.id } });
  for (const e of d.expenses) out.push({ date: e.date, category: e.category, amount: e.amount, label: e.description, ref: { table: 'expenses', id: e.id } });
  for (const doc of d.docs) {
    if (doc.paid && doc.amount > 0) {
      out.push({ date: doc.paidAt || doc.dueDate, category: DOC_BY_KEY[doc.type]?.category ?? 'outros', amount: doc.amount, label: doc.title, ref: { table: 'docs', id: doc.id } });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function serviceTitle(s: Service): string {
  if (s.title) return s.title;
  const names = s.items.map((k) => SERVICE_BY_KEY[k]?.short ?? k);
  if (names.length <= 2) return names.join(' + ') || 'Serviço';
  return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
}

export function monthKey(date: string) { return date.slice(0, 7); }

/** Últimos n meses (inclui o atual), do mais antigo ao mais novo. */
export function lastMonths(n: number, nowISO = today()): string[] {
  const out: string[] = [];
  const d = parseDate(nowISO);
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(toISODate(x).slice(0, 7));
  }
  return out;
}

export function spendingByMonth(spend: Spend[], months: string[]) {
  return months.map((m) => {
    const items = spend.filter((s) => monthKey(s.date) === m);
    const byCat: Record<string, number> = {};
    for (const s of items) byCat[s.category] = (byCat[s.category] ?? 0) + s.amount;
    return { month: m, total: items.reduce((a, s) => a + s.amount, 0), byCat };
  });
}

export function spendingByCategory(spend: Spend[]) {
  const by: Record<string, number> = {};
  for (const s of spend) by[s.category] = (by[s.category] ?? 0) + s.amount;
  return Object.entries(by).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

/* ---------------- Documentos e lembretes ---------------- */

export function docStatus(doc: CarDoc, nowISO = today()): { status: Status; days: number } {
  const days = daysBetween(nowISO, doc.dueDate);
  if (doc.paid) return { status: 'ok', days };
  return { status: days < 0 ? 'overdue' : days <= 30 ? 'soon' : 'ok', days };
}

export function reminderStatus(r: Reminder, km: number, nowISO = today()): Status {
  if (r.done) return 'ok';
  const overdue = (r.dueDate && daysBetween(nowISO, r.dueDate) < 0) || (r.dueKm && km >= r.dueKm);
  if (overdue) return 'overdue';
  const soon = (r.dueDate && daysBetween(nowISO, r.dueDate) <= 15) || (r.dueKm && r.dueKm - km <= 500);
  return soon ? 'soon' : 'ok';
}

export interface Alert { kind: 'plan' | 'doc' | 'reminder' | 'diag'; status: Status; title: string; detail: string; id?: number; key?: string; keys?: string[] }

/** Pendências importantes para o painel e para o selo do ícone. */
export function alerts(d: VehicleData, nowISO = today()): Alert[] {
  const out: Alert[] = [];
  const km = currentKm(d);
  // Itens feitos juntos e que vencem juntos (ex.: óleo + filtro) viram um alerta só.
  const groups = new Map<string, PlanStatus[]>();
  for (const p of allPlanStatus(d, nowISO)) {
    if (p.status !== 'overdue' && p.status !== 'soon') continue;
    const k = `${p.last?.id}|${p.status}|${p.dueKm}|${p.dueDate}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  for (const g of groups.values()) {
    const title = g.length === 1 ? g[0].label : g.map((p, i) => (i ? p.short.toLowerCase() : p.short)).join(' + ');
    out.push({ kind: 'plan', status: g[0].status, title, detail: describeDue(g[0]), key: g[0].plan.typeKey, keys: g.map((p) => p.plan.typeKey) });
  }
  for (const doc of d.docs) {
    const s = docStatus(doc, nowISO);
    if (!doc.paid && s.status !== 'ok') out.push({ kind: 'doc', status: s.status, title: doc.title, detail: s.days < 0 ? `Venceu há ${-s.days} dia${-s.days === 1 ? '' : 's'}` : s.days === 0 ? 'Vence hoje' : `Vence em ${s.days} dia${s.days === 1 ? '' : 's'}`, id: doc.id });
  }
  for (const r of d.reminders) {
    const st = reminderStatus(r, km, nowISO);
    if (!r.done && st !== 'ok') out.push({ kind: 'reminder', status: st, title: r.title, detail: st === 'overdue' ? 'Lembrete vencido' : 'Lembrete próximo', id: r.id });
  }
  const lastDiag = [...d.diags].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (lastDiag && !lastDiag.cleared && lastDiag.stored.length) {
    out.push({ kind: 'diag', status: 'soon', title: `${lastDiag.stored.length} código${lastDiag.stored.length > 1 ? 's' : ''} de erro no último diagnóstico`, detail: lastDiag.stored.join(', '), id: lastDiag.id });
  }
  return out.sort((a, b) => RANK[a.status] - RANK[b.status]);
}

export function describeDue(p: PlanStatus): string {
  if (p.status === 'unknown') return 'Informe quando foi feito pela última vez';
  const parts: string[] = [];
  if (p.remainingKm != null) parts.push(p.remainingKm <= 0 ? `passou ${fmtInt(-p.remainingKm)} km do limite` : `faltam ${fmtInt(p.remainingKm)} km`);
  if (p.remainingDays != null) {
    const d = p.remainingDays;
    parts.push(d < 0 ? `venceu há ${humanDays(-d)}` : d === 0 ? 'vence hoje' : `em ${humanDays(d)}`);
  }
  return cap(parts.join(' · '));
}

export function humanDays(d: number): string {
  if (d < 45) return `${d} dia${d === 1 ? '' : 's'}`;
  const m = Math.round(d / 30.4);
  if (m < 18) return `${m} ${m === 1 ? 'mês' : 'meses'}`;
  const y = Math.round((d / 365) * 10) / 10;
  return `${String(y).replace('.', ',')} anos`;
}

function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
function fmtInt(n: number) { return Math.round(n).toLocaleString('pt-BR'); }

/* ---------------- Notificações agendadas ---------------- */

export interface NotifItem { at: string; title: string; body: string; tag: string; url?: string }

function addDays(s: string, n: number) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/**
 * Lista de avisos para os próximos meses (o servidor só envia os do dia).
 * Manutenção: 7 dias antes da data prevista e no dia; atrasados: hoje e nas 3 semanas seguintes.
 * Documentos: 7 dias antes, na véspera e no dia. Lembretes: véspera e no dia.
 */
export function buildNotifications(d: VehicleData, nowISO = today(), horizonDays = 120): NotifItem[] {
  const out: NotifItem[] = [];
  const car = d.vehicle.nickname || d.vehicle.model;
  const end = addDays(nowISO, horizonDays);
  const push = (at: string, title: string, body: string, tag: string, url = '/') => {
    if (at >= nowISO && at <= end) out.push({ at, title, body, tag, url });
  };
  for (const p of allPlanStatus(d, nowISO)) {
    if (p.status === 'unknown') continue;
    const tag = `plan-${d.vehicle.id}-${p.plan.typeKey}`;
    if (p.status === 'overdue') {
      for (let w = 0; w < 4; w++) push(addDays(nowISO, w * 7), `🔧 ${p.short} atrasado (${car})`, describeDue(p), tag);
      continue;
    }
    if (!p.estimatedDate) continue;
    const km = p.remainingKm != null && p.remainingKm > 0 ? ` (faltam ~${fmtInt(p.remainingKm)} km)` : '';
    push(addDays(p.estimatedDate, -7), `🔧 ${p.short} chegando (${car})`, `Previsto para daqui a uma semana${km}.`, tag);
    push(p.estimatedDate, `🔧 Hora de: ${p.short} (${car})`, `${describeDue(p)}. Toque para registrar quando fizer.`, tag);
  }
  for (const doc of d.docs) {
    if (doc.paid) continue;
    const tag = `doc-${doc.id}`;
    const val = doc.amount ? ` · R$ ${doc.amount.toFixed(2).replace('.', ',')}` : '';
    push(addDays(doc.dueDate, -7), `📄 ${doc.title} vence em 7 dias`, `Vencimento ${doc.dueDate.split('-').reverse().join('/')}${val}`, tag);
    push(addDays(doc.dueDate, -1), `📄 ${doc.title} vence amanhã`, `Não esqueça${val}`, tag);
    push(doc.dueDate, `📄 ${doc.title} vence hoje`, `Último dia${val}`, tag);
    if (doc.dueDate < nowISO) push(nowISO, `📄 ${doc.title} está vencido`, `Venceu em ${doc.dueDate.split('-').reverse().join('/')}`, tag);
  }
  for (const r of d.reminders) {
    if (r.done || !r.dueDate) continue;
    push(addDays(r.dueDate, -1), `🔔 Amanhã: ${r.title}`, r.notes || car, `rem-${r.id}`);
    push(r.dueDate, `🔔 ${r.title}`, r.notes || car, `rem-${r.id}`);
  }
  const seen = new Set<string>();
  return out
    .sort((a, b) => a.at.localeCompare(b.at))
    .filter((i) => { const k = i.tag + i.at; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Dias desde a última vez que o km foi informado (qualquer registro com km). */
export function daysSinceKm(d: VehicleData, nowISO = today()): number {
  const last = kmPoints(d).filter((p) => p.km > 0).map((p) => p.date).sort().pop();
  return last ? daysBetween(last, nowISO) : Infinity;
}
