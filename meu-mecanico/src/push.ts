// Notificações (Web Push) e caixa de entrada do Atalho do iPhone.
import { db, getSetting, setSetting, loadVehicleData } from './db';
import { buildNotifications, type NotifItem } from './logic';

export interface PushDevice { id: string; secret: string }
export interface PendingFuel { at: string; valor: string; posto: string }

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Identidade anônima deste aparelho no servidor (sem conta). */
export async function device(): Promise<PushDevice> {
  let d = await getSetting<PushDevice | null>('pushDevice', null);
  if (!d) {
    d = { id: hex(16), secret: hex(24) };
    await setSetting('pushDevice', d);
  }
  return d;
}
export const deviceKey = (d: PushDevice) => `${d.id}.${d.secret}`;

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || Boolean((navigator as { standalone?: boolean }).standalone);
}
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function pushSupport(): { ok: boolean; reason?: string } {
  if (isIOS() && !isStandalone()) return { ok: false, reason: 'No iPhone, as notificações só funcionam com o app instalado na Tela de Início (Compartilhar → Adicionar à Tela de Início) e aberto por lá.' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, reason: 'Este navegador não suporta notificações. No iPhone é preciso iOS 16.4 ou mais novo.' };
  }
  return { ok: true };
}

async function api(path: string, body?: unknown) {
  const r = await fetch(path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || (r.status === 404 ? 'O servidor de notificações não foi encontrado (o app está publicado na Vercel?).' : j.error || `Erro ${r.status}`));
  return j;
}

function b64ToBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function enablePush(weeklyKm: boolean) {
  const sup = pushSupport();
  if (!sup.ok) throw new Error(sup.reason);
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Permissão negada. Libere em Ajustes → Notificações → Meu Mecânico.');
  const { publicKey } = await api('/api/push?a=vapid');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  const d = await device();
  await api('/api/push?a=subscribe', { key: deviceKey(d), subscription: sub.toJSON(), weeklyKm });
  await setSetting('pushEnabled', true);
  await setSetting('weeklyKm', weeklyKm);
  await syncSchedule(true);
}

export async function disablePush() {
  const reg = await navigator.serviceWorker?.ready;
  await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => {});
  const d = await device();
  await api('/api/push?a=unsubscribe', { key: deviceKey(d) }).catch(() => {});
  await setSetting('pushEnabled', false);
}

export async function testPush() {
  const d = await device();
  return api('/api/push?a=test', { key: deviceKey(d) });
}

/** Monta os avisos de todos os carros e manda para o servidor (só se mudou). */
export async function syncSchedule(force = false) {
  if (!(await getSetting('pushEnabled', false))) return;
  const items: NotifItem[] = [];
  for (const v of await db.vehicles.toArray()) {
    const data = await loadVehicleData(v.id!);
    if (data) items.push(...buildNotifications(data));
  }
  const weeklyKm = await getSetting('weeklyKm', true);
  const sig = JSON.stringify([items, weeklyKm]);
  if (!force && sig === (await getSetting('pushSig', ''))) return;
  const d = await device();
  await api('/api/push?a=schedule', { key: deviceKey(d), items, weeklyKm });
  await setSetting('pushSig', sig);
  await setSetting('pushSyncedAt', new Date().toISOString());
}

/** Endereço que o Atalho do iPhone chama a cada pagamento. */
export async function shortcutURL(filter = false) {
  const d = await device();
  await setSetting('shortcutReady', true);
  return `${location.origin}/api/inbox?k=${deviceKey(d)}${filter ? '&filtro=1' : ''}`;
}

/** Busca abastecimentos recebidos do Atalho e guarda como pendentes. */
export async function pullInbox(): Promise<number> {
  if (!(await getSetting('shortcutReady', false))) return 0;
  const d = await device();
  const r = await fetch(`/api/inbox?k=${deviceKey(d)}&list=1`).catch(() => null);
  if (!r?.ok) return 0;
  const { items } = (await r.json()) as { items: PendingFuel[] };
  if (!items?.length) return 0;
  const pending = await getSetting<PendingFuel[]>('pendingFuel', []);
  await setSetting('pendingFuel', [...pending, ...items]);
  return items.length;
}

export async function dropPending(at: string) {
  const pending = await getSetting<PendingFuel[]>('pendingFuel', []);
  await setSetting('pendingFuel', pending.filter((p) => p.at !== at));
}
