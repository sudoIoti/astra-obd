// Dados fictícios para conhecer o app (sempre relativos à data de hoje).
import { db, type FuelLog, type Service } from './db';
import { createVehicle } from './forms/forms';
import { toISODate, today } from './logic';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export async function loadDemo(): Promise<number> {
  const r = rng(42);
  const now = new Date();
  const daysAgo = (n: number) => toISODate(new Date(now.getTime() - n * 864e5));
  const start = 420; // dias de histórico
  const startKm = 127400;
  const kmPerDay = 36;
  const kmAt = (d: number) => Math.round(startKm + (start - d) * kmPerDay + (r() - 0.5) * 40);

  const id = await createVehicle({
    nickname: 'Astrinha', make: 'Chevrolet', model: 'Astra', version: 'Hatch 2.0 Flex', year: 2009, plate: 'BRA2E19', color: 'Prata',
    fuel: 'flex', tankL: 52, initialKm: startKm, createdAt: new Date(now.getTime() - start * 864e5).toISOString(),
  });

  // Abastecimentos a cada ~9-13 dias, alternando etanol e gasolina por períodos.
  const fuel: FuelLog[] = [];
  let d = start - 2;
  let i = 0;
  while (d > 1) {
    const kind = Math.floor(i / 6) % 2 === 0 ? 'etanol' : 'gasolina';
    const full = r() > 0.15;
    const kmL = kind === 'etanol' ? 6.6 + r() * 1.1 : 9.4 + r() * 1.4;
    const prev = fuel[fuel.length - 1];
    const k = kmAt(d);
    const dist = prev ? k - prev.km : 380;
    const liters = Math.min(50, Math.max(14, dist / kmL));
    const price = kind === 'etanol' ? 4.09 + r() * 0.45 : 5.99 + r() * 0.55;
    fuel.push({
      vehicleId: id, date: daysAgo(d), km: k, liters: +liters.toFixed(2), pricePerL: +price.toFixed(2), total: +(liters * price).toFixed(2),
      fuel: kind, full, station: ['Posto Ipiranga Centro', 'Shell Av. Brasil', 'Posto BR da Marginal'][Math.floor(r() * 3)],
    });
    d -= 9 + Math.floor(r() * 5);
    i++;
  }
  await db.fuel.bulkAdd(fuel);

  const svc = (days: number, items: string[], cost: number, shop: string, notes = '', title?: string): Service =>
    ({ vehicleId: id, date: daysAgo(days), km: kmAt(days), items, cost, shop, notes, title });
  await db.services.bulkAdd([
    svc(400, ['oleo', 'filtro_oleo', 'filtro_ar', 'filtro_comb'], 389.9, 'Auto Center Silva', 'Óleo 5W30 semissintético, 4,5 L.'),
    svc(395, ['correia', 'correia_acess', 'arrefecimento'], 1180, 'Retífica Paulista', 'Kit correia dentada + tensor + bomba d\'água.', 'Kit correia completo'),
    svc(330, ['alinhamento', 'rodizio'], 140, 'Pneus Já'),
    svc(250, ['oleo', 'filtro_oleo'], 269.9, 'Auto Center Silva', 'Óleo 5W30.'),
    svc(240, ['velas', 'cabos'], 420, 'Auto Center Silva', 'Velas NGK + cabos.'),
    svc(200, ['ar_cond', 'filtro_cabine'], 160, 'Clima Car'),
    svc(95, ['filtro_comb', 'alinhamento', 'rodizio'], 230, 'Pneus Já', 'Filtro de combustível trocado junto.'),
    svc(150, ['freios'], 380, 'Freios & Cia', 'Pastilhas dianteiras trocadas. Discos ok.'),
    svc(126, ['oleo', 'filtro_oleo', 'filtro_ar'], 315, 'Auto Center Silva'),
    svc(60, ['bateria'], 520, 'Baterias Moura', 'Bateria 60Ah, garantia 18 meses.'),
    svc(780, ['freio_fluido'], 210, 'Auto Center Silva'),
    svc(420, ['limpeza_bicos'], 250, 'Injeção Center'),
    svc(410, ['alinhamento'], 90, 'Pneus Já'),
  ]);

  const exp = (days: number, category: string, description: string, amount: number) => ({ vehicleId: id, date: daysAgo(days), category, description, amount });
  await db.expenses.bulkAdd([
    exp(5, 'lavagem', 'Lavagem completa', 70), exp(12, 'estacionamento', 'Shopping', 18), exp(33, 'pedagio', 'Viagem praia', 46.8),
    exp(40, 'lavagem', 'Lavagem simples', 40), exp(70, 'estacionamento', 'Mensal centro', 180), exp(95, 'acessorios', 'Palhetas', 89.9),
    exp(130, 'multa', 'Velocidade (média)', 130.16), exp(160, 'lavagem', 'Higienização interna', 150), exp(200, 'estacionamento', 'Aeroporto', 96),
  ]);

  const y = now.getFullYear();
  const mkDoc = (type: string, title: string, dueDate: string, amount: number, paid: boolean, paidAt?: string) =>
    ({ vehicleId: id, type, title, dueDate, amount, paid, paidAt, repeatYearly: type !== 'multa', notes: '' });
  await db.docs.bulkAdd([
    mkDoc('ipva', `IPVA ${y}`, `${y}-01-20`, 1286.4, true, `${y}-01-18`),
    mkDoc('licenciamento', `Licenciamento ${y}`, `${y}-07-31`, 160.22, true, `${y}-07-12`),
    mkDoc('seguro', `Seguro ${y}`, daysAgo(-20), 2380, false),
    mkDoc('ipva', `IPVA ${y + 1}`, `${y + 1}-01-20`, 1210, false),
  ]);

  await db.reminders.bulkAdd([
    { vehicleId: id, title: 'Calibrar pneus (32 psi)', dueDate: daysAgo(-4), notes: 'Inclui o estepe', done: false },
    { vehicleId: id, title: 'Trocar palhetas', dueKm: kmAt(0) + 3000, notes: '', done: false },
  ]);

  await db.diags.bulkAdd([
    { vehicleId: id, date: new Date(now.getTime() - 90 * 864e5).toISOString(), km: kmAt(90), stored: ['P0171'], pending: [], cleared: true, protocol: 'ISO 14230-4 KWP (rápido)', notes: 'Mangueira de vácuo rachada, trocada.' },
    { vehicleId: id, date: new Date(now.getTime() - 6 * 864e5).toISOString(), km: kmAt(6), stored: ['P0133'], pending: ['P0300'], cleared: false, protocol: 'ISO 14230-4 KWP (rápido)', readings: { '12': 820, '5': 91, battery: 14.1, '6': 2.3, '7': 6.2 }, notes: '' },
  ]);
  await db.odometer.add({ vehicleId: id, date: today(), km: kmAt(0), source: 'manual' });
  return id;
}
