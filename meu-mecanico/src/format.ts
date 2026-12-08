import { parseDate, daysBetween, today } from './logic';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const money = (n: number) => brl.format(n || 0);
export const money0 = (n: number) => brl0.format(n || 0);
export const km = (n: number) => `${Math.round(n || 0).toLocaleString('pt-BR')} km`;
export const int = (n: number) => Math.round(n || 0).toLocaleString('pt-BR');
export const dec = (n: number, d = 1) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function dateShort(s: string) {
  const d = parseDate(s);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
}
export function dateLong(s: string) {
  const d = parseDate(s);
  return `${d.getDate()} de ${MONTHS_LONG[d.getMonth()]} de ${d.getFullYear()}`;
}
export function monthLabel(ym: string, long = false) {
  const [y, m] = ym.split('-').map(Number);
  return long ? `${MONTHS_LONG[m - 1]} ${y}` : MONTHS[m - 1];
}
export function relative(s: string) {
  const d = daysBetween(s, today());
  if (d === 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d === -1) return 'amanhã';
  if (d > 0 && d < 30) return `há ${d} dias`;
  if (d < 0 && d > -30) return `em ${-d} dias`;
  return dateShort(s);
}

/** Converte "1.234,56" ou "1234.56" em número. */
export function parseNum(s: string | number): number {
  if (typeof s === 'number') return s;
  const t = String(s).trim().replace(/\s/g, '').replace(/R\$/i, '');
  if (!t) return 0;
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/\.(?=\d{3}(\D|$))/g, '');
  const n = parseFloat(norm);
  return Number.isFinite(n) ? n : 0;
}
