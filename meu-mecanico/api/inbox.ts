// Recebe compras do Atalho do iPhone (automação "Transação"/Wallet) e entrega ao app.
//   Atalho:  POST /api/inbox?k=<chave>   corpo JSON { "valor": ..., "posto": ... }  (ou os mesmos campos na URL)
//   App:     GET  /api/inbox?k=<chave>&list=1   devolve e limpa a fila
import { auth, hasStorage, noStorage, json, redis, saveDevice, send, looksLikeFuel, type InboxItem } from './_lib.js';

async function receive(req: Request, fields: Record<string, unknown>) {
  const url = new URL(req.url);
  const who = await auth(url.searchParams.get('k'));
  if (!who) return json({ error: 'unauthorized' }, 401);
  const pick = (...names: string[]) => {
    for (const n of names) {
      const v = fields[n] ?? url.searchParams.get(n);
      if (v != null && String(v).trim()) return String(v).trim();
    }
    return '';
  };
  const valor = pick('valor', 'amount', 'Valor', 'Amount');
  const posto = pick('posto', 'merchant', 'estabelecimento', 'Merchant', 'name');
  const filter = pick('filtro', 'filter') === '1';
  if (!valor) return json({ error: 'faltou o valor' }, 400);
  if (filter && !looksLikeFuel(posto)) return json({ ok: true, ignored: true, reason: 'não parece um posto' });

  const item: InboxItem = { at: new Date().toISOString(), valor: valor.slice(0, 40), posto: posto.slice(0, 80) };
  await redis('RPUSH', `inbox:${who.id}`, JSON.stringify(item));
  await redis('EXPIRE', `inbox:${who.id}`, 60 * 60 * 24 * 30);
  if (who.dev.sub) {
    const ok = await send(who.dev.sub, {
      title: '⛽ Abastecimento registrado',
      body: `${valor}${posto ? ` em ${posto}` : ''}. Toque para informar os litros e o km.`,
      url: '/?inbox=1', tag: 'inbox',
    }).catch(() => true);
    if (!ok) { who.dev.sub = undefined; await saveDevice(who.id, who.dev); }
  }
  return json({ ok: true });
}

export async function GET(req: Request) {
  if (!hasStorage()) return noStorage();
  const url = new URL(req.url);
  if (url.searchParams.get('list') !== '1') return receive(req, {});
  const who = await auth(url.searchParams.get('k'));
  if (!who) return json({ error: 'unauthorized' }, 401);
  const key = `inbox:${who.id}`;
  const raw = (await redis<string[]>('LRANGE', key, 0, -1)) ?? [];
  if (raw.length) await redis('DEL', key);
  return json({ items: raw.map((r) => JSON.parse(r) as InboxItem) });
}

export async function POST(req: Request) {
  if (!hasStorage()) return noStorage();
  const text = await req.text();
  let fields: Record<string, unknown> = {};
  try { fields = text ? JSON.parse(text) : {}; } catch { fields = Object.fromEntries(new URLSearchParams(text)); }
  return receive(req, fields);
}
