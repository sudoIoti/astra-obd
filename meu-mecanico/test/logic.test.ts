import { describe, it, expect } from 'vitest';
import { fuelSegments, fuelStats, ethanolAdvice, planStatus, addMonths, currentKm, alerts, allSpending } from '../src/logic';
import { parseNum } from '../src/format';
import { encodeDiag, decodeDiag } from '../src/backup';
import type { VehicleData, FuelLog } from '../src/db';

const f = (date: string, km: number, liters: number, full = true, fuel: 'etanol' | 'gasolina' = 'gasolina'): FuelLog =>
  ({ vehicleId: 1, date, km, liters, pricePerL: 6, total: liters * 6, fuel, full, station: '' });

const base = (over: Partial<VehicleData> = {}): VehicleData => ({
  vehicle: { id: 1, nickname: '', make: 'Chevrolet', model: 'Astra', version: '2.0', year: 2009, plate: '', color: '', fuel: 'flex', tankL: 52, initialKm: 100000, createdAt: '2026-01-01T00:00:00Z' },
  odometer: [], services: [], fuel: [], expenses: [], docs: [], plans: [], reminders: [], diags: [], ...over,
});

describe('combustível', () => {
  it('calcula km/L entre tanques cheios somando parciais', () => {
    const segs = fuelSegments([f('2026-01-01', 1000, 40), f('2026-01-05', 1200, 10, false), f('2026-01-10', 1500, 40)]);
    expect(segs).toHaveLength(1);
    expect(segs[0].kmL).toBeCloseTo(500 / 50);
  });
  it('separa por combustível e marca misto', () => {
    const s = fuelStats([f('2026-01-01', 1000, 40, true, 'etanol'), f('2026-01-10', 1350, 50, true, 'etanol'), f('2026-01-20', 1850, 50, true, 'gasolina')]);
    expect(s.byFuel.etanol.kmL).toBeCloseTo(7);
    expect(s.byFuel.gasolina.kmL).toBeCloseTo(10);
  });
  it('etanol x gasolina usa o consumo real quando existe', () => {
    expect(ethanolAdvice(4, 6).best).toBe('etanol');
    expect(ethanolAdvice(4.5, 6).best).toBe('gasolina');
    const s = fuelStats([f('2026-01-01', 1000, 40, true, 'etanol'), f('2026-01-10', 1400, 50, true, 'etanol'), f('2026-01-20', 1900, 50, true, 'gasolina')]);
    expect(ethanolAdvice(4.5, 6, s).threshold).toBeCloseTo(0.8);
    expect(ethanolAdvice(4.5, 6, s).best).toBe('etanol');
  });
});

describe('plano', () => {
  const plan = { id: 1, vehicleId: 1, typeKey: 'oleo', everyKm: 5000, everyMonths: 6, enabled: true };
  it('sem registro fica desconhecido', () => {
    expect(planStatus(base({ plans: [plan] }), plan, '2026-03-01').status).toBe('unknown');
  });
  it('vence por km ou por data', () => {
    const svc = { id: 1, vehicleId: 1, date: '2026-01-01', km: 100000, items: ['oleo'], cost: 0, shop: '', notes: '' };
    const ok = base({ services: [svc], odometer: [{ vehicleId: 1, date: '2026-02-01', km: 101000, source: 'manual' }] });
    expect(planStatus(ok, plan, '2026-02-01').status).toBe('ok');
    const byKm = base({ services: [svc], odometer: [{ vehicleId: 1, date: '2026-02-01', km: 104700, source: 'manual' }] });
    expect(planStatus(byKm, plan, '2026-02-01').status).toBe('soon');
    expect(planStatus(byKm, plan, '2026-02-01').remainingKm).toBe(300);
    expect(planStatus(ok, plan, '2026-07-10').status).toBe('overdue');
  });
  it('agrupa óleo + filtro no mesmo alerta', () => {
    const svc = { id: 1, vehicleId: 1, date: '2025-01-01', km: 100000, items: ['oleo', 'filtro_oleo'], cost: 0, shop: '', notes: '' };
    const d = base({ services: [svc], plans: [plan, { ...plan, id: 2, typeKey: 'filtro_oleo' }] });
    const a = alerts(d, '2026-03-01');
    expect(a).toHaveLength(1);
    expect(a[0].keys).toEqual(['oleo', 'filtro_oleo']);
  });
});

describe('utilidades', () => {
  it('addMonths respeita fim de mês', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-03-15', 12)).toBe('2027-03-15');
  });
  it('parseNum aceita formato brasileiro', () => {
    expect(parseNum('1.234,56')).toBe(1234.56);
    expect(parseNum('5,79')).toBe(5.79);
    expect(parseNum('145.000')).toBe(145000);
    expect(parseNum('42.5')).toBe(42.5);
  });
  it('km atual é o maior conhecido', () => {
    expect(currentKm(base({ fuel: [f('2026-01-01', 120000, 40)] }))).toBe(120000);
  });
  it('documento pago entra nos gastos', () => {
    const d = base({ docs: [{ id: 1, vehicleId: 1, type: 'ipva', title: 'IPVA', dueDate: '2026-01-20', amount: 1000, paid: true, paidAt: '2026-01-18', repeatYearly: true, notes: '' }] });
    expect(allSpending(d)[0]).toMatchObject({ category: 'impostos', amount: 1000 });
  });
  it('código de transferência do diagnóstico ida e volta', () => {
    const diag = { stored: ['P0133'], pending: [], notes: 'ação', km: 1 };
    expect(decodeDiag('texto ' + encodeDiag(diag))).toEqual(diag);
  });
});

import { buildNotifications } from '../src/logic';
describe('avisos agendados', () => {
  it('avisa 7 dias antes, no dia, e documentos vencendo', () => {
    const plan = { id: 1, vehicleId: 1, typeKey: 'oleo', everyKm: 0, everyMonths: 6, enabled: true };
    const d = base({
      plans: [plan],
      services: [{ id: 1, vehicleId: 1, date: '2026-01-10', km: 100000, items: ['oleo'], cost: 0, shop: '', notes: '' }],
      docs: [{ id: 5, vehicleId: 1, type: 'ipva', title: 'IPVA 2027', dueDate: '2026-06-20', amount: 1000, paid: false, repeatYearly: true, notes: '' }],
    });
    const items = buildNotifications(d, '2026-06-01');
    const at = items.map((i) => `${i.at} ${i.tag}`);
    expect(at).toContain('2026-06-13 doc-5');
    expect(at).toContain('2026-06-20 doc-5');
    expect(at).toContain('2026-07-03 plan-1-oleo');
    expect(at).toContain('2026-07-10 plan-1-oleo');
    expect(items.every((i) => i.at >= '2026-06-01')).toBe(true);
  });
});
