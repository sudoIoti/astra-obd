import { useState } from 'react';
import { Plus, Fuel as FuelIcon, Leaf, Flame, Calculator } from 'lucide-react';
import { useApp, useData } from '../state';
import { Page, Section, Card, Empty, Button, List, Row, Input, cx } from '../ui/kit';
import { LineChart } from '../ui/charts';
import { fuelSegments, fuelStats, ethanolAdvice } from '../logic';
import { FUEL_LABEL, FUEL_COLOR } from '../catalog';
import { money, money0, dec, int, dateShort, parseNum } from '../format';
import { FuelForm } from '../forms/forms';

export function FuelScreen() {
  const data = useData();
  const { openSheet } = useApp();
  const stats = fuelStats(data.fuel);
  const segs = fuelSegments(data.fuel);
  const sorted = [...data.fuel].sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km);
  const segByTo = new Map(segs.map((s) => [s.to.id, s]));
  const flex = data.vehicle.fuel === 'flex';
  const [limit, setLimit] = useState(12);

  return (
    <Page title="Abastecimento" subtitle={stats.avgKmL ? `Média geral de ${dec(stats.avgKmL)} km/L` : 'Consumo e preços'}
      action={<button className="icon-btn" onClick={() => openSheet(() => <FuelForm />)} aria-label="Novo abastecimento"><Plus size={20} /></button>}>
      {flex && <EthanolCalc />}

      {data.fuel.length === 0 ? (
        <Empty icon={<FuelIcon size={28} />} title="Nenhum abastecimento" text="Registre cada abastecimento e marque quando completar o tanque para ver o consumo real do seu carro."
          action={<Button icon={<Plus size={18} />} onClick={() => openSheet(() => <FuelForm />)}>Registrar abastecimento</Button>} />
      ) : (
        <>
          <Section title="Consumo">
            <div className="grid2">
              {(['etanol', 'gasolina'] as const).filter((f) => flex || stats.byFuel[f]).map((f) => (
                <Card key={f}>
                  <div className="stat">
                    <small>{f === 'etanol' ? <Leaf size={14} color={FUEL_COLOR.etanol} /> : <Flame size={14} color={FUEL_COLOR.gasolina} />}{FUEL_LABEL[f]}</small>
                    <strong>{stats.byFuel[f] ? dec(stats.byFuel[f].kmL) : '—'}<em>km/L</em></strong>
                    <span className="delta">{stats.byFuel[f] ? `${money(stats.byFuel[f].costPerKm)}/km` : 'sem tanques completos'}</span>
                  </div>
                </Card>
              ))}
              {!flex && Object.keys(stats.byFuel).length === 0 && <Card><div className="stat"><small>Média</small><strong>—</strong></div></Card>}
            </div>
            {segs.length >= 2 && (
              <Card className="mt12">
                <LineChart points={segs.slice(-12).map((s) => ({ label: `${dateShort(s.date)} · ${FUEL_LABEL[s.fuel]}`, value: s.kmL, color: FUEL_COLOR[s.fuel] }))} />
              </Card>
            )}
            <div className="grid3 mt12">
              <MiniStat label="Litros" value={int(stats.totalLiters)} />
              <MiniStat label="Gasto total" value={money0(stats.totalSpent)} />
              <MiniStat label="Abastecidas" value={String(data.fuel.length)} />
            </div>
          </Section>

          <Section title="Histórico">
            <List>
              {sorted.slice(0, limit).map((f) => {
                const seg = segByTo.get(f.id);
                return (
                  <Row key={f.id} onClick={() => openSheet(() => <FuelForm record={f} />)} chevron={false}
                    icon={f.fuel === 'etanol' ? <Leaf size={18} /> : <Flame size={18} />} iconColor={FUEL_COLOR[f.fuel]}
                    title={<>{dec(f.liters, 1)} L · {money(f.pricePerL)}/L</>}
                    subtitle={`${dateShort(f.date)} · ${int(f.km)} km${f.station ? ` · ${f.station}` : ''}${f.full ? '' : ' · parcial'}`}
                    value={money(f.total)} valueSub={seg ? `${dec(seg.kmL)} km/L` : f.full ? 'tanque cheio' : ''} />
                );
              })}
            </List>
            {sorted.length > limit && <Button block variant="secondary" onClick={() => setLimit((n) => n + 30)}>Ver mais ({sorted.length - limit})</Button>}
            <p className="note">O consumo é calculado entre dois abastecimentos de tanque cheio, somando os parciais no meio.</p>
          </Section>
        </>
      )}
    </Page>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="card" style={{ padding: 12 }}><div className="stat"><small style={{ fontSize: 12 }}>{label}</small><strong style={{ fontSize: 18 }}>{value}</strong></div></div>;
}

function EthanolCalc() {
  const data = useData();
  const stats = fuelStats(data.fuel);
  const [e, setE] = useState(stats.lastPrice.etanol ? String(stats.lastPrice.etanol.toFixed(2)).replace('.', ',') : '');
  const [g, setG] = useState(stats.lastPrice.gasolina ? String(stats.lastPrice.gasolina.toFixed(2)).replace('.', ',') : '');
  const pe = parseNum(e), pg = parseNum(g);
  const adv = pe > 0 && pg > 0 ? ethanolAdvice(pe, pg, stats) : null;
  return (
    <Section title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Calculator size={18} />Etanol ou gasolina?</span>}>
      <Card>
        <div className="flex-card">
          <div className={cx('fuelbox', adv?.best === 'etanol' && 'win')}>
            <small>Etanol</small>
            <Input value={e} onChange={setE} inputMode="decimal" placeholder="0,00" />
          </div>
          <span className="vs">VS</span>
          <div className={cx('fuelbox', adv?.best === 'gasolina' && 'win')}>
            <small>Gasolina</small>
            <Input value={g} onChange={setG} inputMode="decimal" placeholder="0,00" />
          </div>
        </div>
        <div className="verdict">
          {adv ? (
            <span>
              Abasteça com <b>{FUEL_LABEL[adv.best].toLowerCase()}</b>. O etanol custa {Math.round(adv.ratio * 100)}% da gasolina;
              compensa até {Math.round(adv.threshold * 100)}%{adv.personal ? ' (calculado com o consumo real do seu carro)' : ' (regra dos 70%)'}.
            </span>
          ) : <span className="muted">Digite o preço do litro no posto para comparar.</span>}
        </div>
      </Card>
    </Section>
  );
}
