import { db, DATA_TABLES, setSetting } from './db';
import { allPlanStatus, today, type PlanStatus } from './logic';
import type { VehicleData } from './db';

export const BACKUP_FORMAT = 'meu-mecanico-backup';

export async function exportAll() {
  const tables: Record<string, unknown[]> = {};
  for (const t of DATA_TABLES) tables[t] = await db.table(t).toArray();
  return { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), tables };
}

export async function importAll(json: unknown, mode: 'replace' = 'replace') {
  const data = json as { format?: string; tables?: Record<string, unknown[]> };
  if (data?.format !== BACKUP_FORMAT || !data.tables) throw new Error('Este arquivo não é um backup do Meu Mecânico.');
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      if (mode === 'replace') await db.table(t).clear();
      const rows = data.tables![t];
      if (Array.isArray(rows) && rows.length) await db.table(t).bulkPut(rows);
    }
  });
  const first = await db.vehicles.toCollection().first();
  if (first?.id) await setSetting('activeVehicle', first.id);
  return first?.id ?? null;
}

/** Compartilha (iPhone: menu de compartilhar → Salvar em Arquivos) ou baixa um arquivo. */
export async function shareOrDownload(filename: string, content: string, mime: string) {
  const file = new File([content], filename, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

export async function backupNow() {
  const data = await exportAll();
  const name = `meu-mecanico-backup-${today()}.json`;
  const r = await shareOrDownload(name, JSON.stringify(data), 'application/json');
  if (r !== 'cancelled') await setSetting('lastBackup', new Date().toISOString());
  return r;
}

/* ---------- Calendário (.ics) ---------- */

function icsDate(d: string) { return d.replace(/-/g, ''); }
function esc(s: string) { return s.replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n'); }

export function buildICS(d: VehicleData): string {
  const car = `${d.vehicle.model}${d.vehicle.plate ? ` ${d.vehicle.plate}` : ''}`;
  const events: { uid: string; date: string; title: string; desc: string }[] = [];
  for (const doc of d.docs) {
    if (!doc.paid) events.push({ uid: `doc-${doc.id}`, date: doc.dueDate, title: `${doc.title} (${car})`, desc: doc.amount ? `Valor: R$ ${doc.amount.toFixed(2)}` : '' });
  }
  for (const p of allPlanStatus(d) as PlanStatus[]) {
    if (p.status === 'unknown' || !p.estimatedDate) continue;
    events.push({ uid: `plan-${p.plan.typeKey}-${d.vehicle.id}`, date: p.estimatedDate < today() ? today() : p.estimatedDate, title: `${p.short}: hora da manutenção (${car})`, desc: `Previsão do Meu Mecânico.${p.dueKm ? ` Vence com ${p.dueKm} km.` : ''}` });
  }
  for (const r of d.reminders) {
    if (!r.done && r.dueDate) events.push({ uid: `rem-${r.id}`, date: r.dueDate, title: `${r.title} (${car})`, desc: r.notes });
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meu Mecanico//PT-BR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Meu Mecânico'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@meu-mecanico`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${icsDate(e.date)}`,
      `DTEND;VALUE=DATE:${icsDate(nextDay(e.date))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.desc)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:-P3DT0H0M0S', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function nextDay(d: string) {
  const x = new Date(d + 'T12:00:00');
  x.setDate(x.getDate() + 1);
  return x.toISOString().slice(0, 10);
}

/* ---------- Diagnóstico entre navegadores (Bluefy → app instalado) ---------- */

export const DIAG_PREFIX = 'MM1:';

export function encodeDiag(diag: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(diag));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return DIAG_PREFIX + btoa(bin);
}

export function decodeDiag(code: string): Record<string, unknown> {
  const t = code.trim();
  const i = t.indexOf(DIAG_PREFIX);
  if (i < 0) throw new Error('Código inválido. Ele começa com MM1:');
  const bin = atob(t.slice(i + DIAG_PREFIX.length).replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
