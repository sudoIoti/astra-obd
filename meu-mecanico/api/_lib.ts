// Utilidades do servidor de notificações (funções da Vercel).
// Arquivos começados com "_" não viram rotas.
import * as webpush from 'web-push';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

export const hasStorage = () => Boolean(URL_ && TOKEN);

/** Executa um comando no Upstash Redis via REST. */
export async function redis<T = unknown>(...cmd: (string | number)[]): Promise<T> {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = (await r.json()) as { result?: T; error?: string };
  if (j.error) throw new Error(j.error);
  return j.result as T;
}

export interface Device {
  secret: string;
  sub?: webpush.PushSubscription;
  items: NotifItem[];
  weeklyKm: boolean;
  weekday: number;
  updatedAt: string;
}
export interface NotifItem { at: string; title: string; body: string; tag: string; url?: string }
export interface InboxItem { at: string; valor: string; posto: string }

export async function getDevice(id: string): Promise<Device | null> {
  const raw = await redis<string | null>('GET', `dev:${id}`);
  return raw ? (JSON.parse(raw) as Device) : null;
}
export async function saveDevice(id: string, d: Device) {
  await redis('SET', `dev:${id}`, JSON.stringify(d));
  await redis('SADD', 'devs', id);
}

/** Lê "id.segredo" e confere o segredo. Cria o aparelho no primeiro uso. */
export async function auth(key: string | null, create = false): Promise<{ id: string; dev: Device } | null> {
  const m = /^([a-f0-9]{16,64})\.([a-f0-9]{16,128})$/.exec(key || '');
  if (!m) return null;
  const [, id, secret] = m;
  let dev = await getDevice(id);
  if (!dev && create) {
    dev = { secret, items: [], weeklyKm: true, weekday: 0, updatedAt: new Date().toISOString() };
    await saveDevice(id, dev);
  }
  if (!dev || dev.secret !== secret) return null;
  return { id, dev };
}

/** Chaves VAPID: das variáveis de ambiente ou geradas uma vez e guardadas no Redis. */
export async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const saved = await redis<string | null>('GET', 'vapid');
  if (saved) return JSON.parse(saved);
  const keys = webpush.generateVAPIDKeys();
  await redis('SET', 'vapid', JSON.stringify(keys), 'NX');
  return JSON.parse((await redis<string>('GET', 'vapid'))!);
}

/** Envia um push. Devolve false se a assinatura morreu (app removido, permissão revogada). */
export async function send(sub: webpush.PushSubscription, payload: { title: string; body: string; url?: string; tag?: string }) {
  const keys = await vapid();
  webpush.setVapidDetails('mailto:meu-mecanico@users.noreply.github.com', keys.publicKey, keys.privateKey);
  try {
    await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 60 * 60 * 12, urgency: 'normal' });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return false;
    throw e;
  }
}

/** Data de hoje e dia da semana no fuso de São Paulo. */
export function todayBR(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { date: `${get('year')}-${get('month')}-${get('day')}`, weekday };
}

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export const noStorage = () => json({ error: 'no-storage', message: 'Conecte um banco Upstash Redis ao projeto na Vercel (Storage) e faça um novo deploy.' }, 503);

/** Nomes que indicam posto de combustível (usado só quando a URL do Atalho tem filtro=1). */
const FUEL_RE = /(posto|combust|shell|ipiranga|petrobras|br ?mania|ra[ií]zen|petro|gas station|fuel|gnv|abastec|derivados)/i;
export const looksLikeFuel = (merchant: string) => FUEL_RE.test(merchant.normalize('NFC'));
