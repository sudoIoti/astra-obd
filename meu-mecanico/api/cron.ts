// Roda uma vez por dia (vercel.json → crons). Envia os avisos do dia e o pedido semanal de km.
import { hasStorage, noStorage, json, redis, getDevice, saveDevice, send, todayBR } from './_lib.js';

export async function GET(req: Request) {
  if (process.env.CRON_SECRET && req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return json({ error: 'unauthorized' }, 401);
  }
  if (!hasStorage()) return noStorage();
  const { date, weekday } = todayBR();
  const ids = (await redis<string[]>('SMEMBERS', 'devs')) ?? [];
  let sent = 0;
  for (const id of ids) {
    const dev = await getDevice(id);
    const sub = dev?.sub;
    if (!dev || !sub) continue;
    // Evita mandar duas vezes no mesmo dia se o cron rodar de novo.
    const first = await redis<string | null>('SET', `sent:${id}:${date}`, '1', 'NX', 'EX', 60 * 60 * 36);
    if (first !== 'OK') continue;
    const today = dev.items.filter((i) => i.at === date);
    const msgs = today.length > 3
      ? [{ title: `${today.length} avisos do seu carro`, body: today.slice(0, 3).map((i) => i.title).join(' · ') + '…', url: '/', tag: 'resumo' }]
      : today.map((i) => ({ title: i.title, body: i.body, url: i.url ?? '/', tag: i.tag }));
    if (dev.weeklyKm && weekday === dev.weekday) {
      msgs.push({ title: 'Qual a quilometragem hoje? 🚗', body: 'Atualize o km para o app calcular as próximas trocas.', url: '/?km=1', tag: 'km' });
    }
    for (const m of msgs) {
      try {
        const ok = await send(sub, m);
        if (!ok) { dev.sub = undefined; await saveDevice(id, dev); break; }
        sent++;
      } catch (e) {
        console.error('push falhou', id, e);
      }
    }
  }
  return json({ ok: true, date, devices: ids.length, sent });
}
