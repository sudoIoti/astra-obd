// /api/push?a=vapid | subscribe | schedule | test | status
import { auth, hasStorage, noStorage, json, vapid, saveDevice, send, type NotifItem } from './_lib.js';

export async function GET(req: Request) {
  if (!hasStorage()) return noStorage();
  const a = new URL(req.url).searchParams.get('a');
  if (a === 'vapid') return json({ publicKey: (await vapid()).publicKey });
  return json({ ok: true });
}

export async function POST(req: Request) {
  if (!hasStorage()) return noStorage();
  const url = new URL(req.url);
  const a = url.searchParams.get('a');
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const who = await auth(String(body.key ?? ''), a === 'subscribe');
  if (!who) return json({ error: 'unauthorized' }, 401);
  const { id, dev } = who;

  if (a === 'subscribe') {
    dev.sub = body.subscription as typeof dev.sub;
    if (typeof body.weeklyKm === 'boolean') dev.weeklyKm = body.weeklyKm;
    dev.updatedAt = new Date().toISOString();
    await saveDevice(id, dev);
    return json({ ok: true });
  }
  if (a === 'schedule') {
    const items = Array.isArray(body.items) ? (body.items as NotifItem[]).slice(0, 200) : [];
    dev.items = items.filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.at) && i.title).map((i) => ({
      at: i.at, title: String(i.title).slice(0, 120), body: String(i.body ?? '').slice(0, 240), tag: String(i.tag ?? '').slice(0, 80), url: i.url,
    }));
    if (typeof body.weeklyKm === 'boolean') dev.weeklyKm = body.weeklyKm;
    dev.updatedAt = new Date().toISOString();
    await saveDevice(id, dev);
    return json({ ok: true, count: dev.items.length });
  }
  if (a === 'test') {
    if (!dev.sub) return json({ error: 'no-subscription' }, 400);
    const ok = await send(dev.sub, { title: 'Meu Mecânico', body: 'As notificações estão funcionando 🚗', url: '/', tag: 'teste' });
    return json({ ok });
  }
  if (a === 'unsubscribe') {
    dev.sub = undefined;
    await saveDevice(id, dev);
    return json({ ok: true });
  }
  return json({ error: 'unknown action' }, 400);
}
