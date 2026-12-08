import { describe, it, expect, vi, beforeAll } from 'vitest';

// Redis em memória atrás de um fetch falso (mesmo formato da API REST do Upstash).
const store = new Map<string, unknown>();
const sent: { sub: unknown; payload: string }[] = [];

vi.mock('web-push', () => ({
  default: {
    generateVAPIDKeys: () => ({ publicKey: 'PUB', privateKey: 'PRIV' }),
    setVapidDetails: () => {},
    sendNotification: async (sub: unknown, payload: string) => { sent.push({ sub, payload }); return {}; },
  },
}));

function redisExec(cmd: (string | number)[]) {
  const [op, key, ...rest] = cmd.map(String);
  const list = () => (store.get(key) as string[] | undefined) ?? [];
  switch (op) {
    case 'GET': return store.get(key) ?? null;
    case 'SET': {
      if (rest.includes('NX') && store.has(key)) return null;
      store.set(key, rest[0]);
      return 'OK';
    }
    case 'SADD': { const s = new Set((store.get(key) as string[]) ?? []); s.add(rest[0]); store.set(key, [...s]); return 1; }
    case 'SMEMBERS': return store.get(key) ?? [];
    case 'RPUSH': store.set(key, [...list(), rest[0]]); return list().length;
    case 'LRANGE': return list();
    case 'DEL': store.delete(key); return 1;
    case 'EXPIRE': return 1;
  }
  throw new Error('cmd ' + op);
}

beforeAll(() => {
  process.env.KV_REST_API_URL = 'https://redis.test';
  process.env.KV_REST_API_TOKEN = 't';
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url).startsWith('https://redis.test')) return Response.json({ result: redisExec(JSON.parse(String(init!.body))) });
    return real(url, init);
  }) as typeof fetch;
});

const KEY = 'a'.repeat(32) + '.' + 'b'.repeat(48);
const post = (path: string, body: unknown) => new Request(`https://app.test${path}`, { method: 'POST', body: JSON.stringify(body) });

describe('servidor de notificações', () => {
  it('assina, agenda e o cron envia os avisos do dia', async () => {
    const push = await import('../api/push');
    const cron = await import('../api/cron');
    const { todayBR } = await import('../api/_lib');
    expect(await (await push.GET(new Request('https://app.test/api/push?a=vapid'))).json()).toEqual({ publicKey: 'PUB' });
    const sub = { endpoint: 'https://push.test/x', keys: { p256dh: 'p', auth: 'a' } };
    expect((await push.POST(post('/api/push?a=subscribe', { key: KEY, subscription: sub, weeklyKm: false }))).status).toBe(200);
    const { date } = todayBR();
    await push.POST(post('/api/push?a=schedule', { key: KEY, items: [{ at: date, title: 'Óleo', body: 'hoje', tag: 'oleo' }, { at: '2099-01-01', title: 'Futuro', body: '', tag: 'x' }] }));
    // segredo errado é recusado
    expect((await push.POST(post('/api/push?a=schedule', { key: 'a'.repeat(32) + '.' + 'c'.repeat(48), items: [] }))).status).toBe(401);
    sent.length = 0;
    const r = await (await cron.GET(new Request('https://app.test/api/cron'))).json();
    expect(r.sent).toBe(1);
    expect(JSON.parse(sent[0].payload).title).toBe('Óleo');
    // segunda execução no mesmo dia não repete
    expect((await (await cron.GET(new Request('https://app.test/api/cron'))).json()).sent).toBe(0);
  });

  it('recebe abastecimento do Atalho, avisa e entrega ao app uma vez', async () => {
    const inbox = await import('../api/inbox');
    sent.length = 0;
    const r = await inbox.POST(post(`/api/inbox?k=${KEY}`, { valor: 'R$ 250,00', posto: 'AUTO POSTO SHELL' }));
    expect(r.status).toBe(200);
    expect(JSON.parse(sent[0].payload).url).toBe('/?inbox=1');
    // com filtro, compra que não é de posto é ignorada
    expect(await (await inbox.POST(post(`/api/inbox?k=${KEY}&filtro=1`, { valor: '30', posto: 'Padaria' }))).json()).toMatchObject({ ignored: true });
    const list = await (await inbox.GET(new Request(`https://app.test/api/inbox?k=${KEY}&list=1`))).json();
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ valor: 'R$ 250,00', posto: 'AUTO POSTO SHELL' });
    expect((await (await inbox.GET(new Request(`https://app.test/api/inbox?k=${KEY}&list=1`))).json()).items).toHaveLength(0);
    expect((await inbox.POST(post(`/api/inbox?k=bad`, { valor: '1' }))).status).toBe(401);
  });
});
