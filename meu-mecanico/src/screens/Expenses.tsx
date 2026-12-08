import { useState } from 'react';
import { Plus, Receipt } from 'lucide-react';
import { useApp, useData } from '../state';
import { Page, Section, Card, Empty, Button, List, Row, Segmented } from '../ui/kit';
import { MonthBars, Donut, Legend } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { allSpending, lastMonths, spendingByMonth, spendingByCategory, currentKm, type Spend } from '../logic';
import { CATEGORY_BY_KEY } from '../catalog';
import { money, money0, dateShort, monthLabel, dec } from '../format';
import { ExpenseForm, FuelForm, ServiceForm, DocForm } from '../forms/forms';

export function Expenses() {
  const data = useData();
  const { openSheet } = useApp();
  const [range, setRange] = useState<'6' | '12' | 'all'>('6');
  const spend = allSpending(data);
  const months = lastMonths(range === '6' ? 6 : 12);
  const from = range === 'all' ? '0000' : months[0];
  const inRange = spend.filter((s) => s.date.slice(0, 7) >= from);
  const byMonth = spendingByMonth(spend, months);
  const byCat = spendingByCategory(inRange);
  const total = inRange.reduce((a, s) => a + s.amount, 0);
  const nMonths = range === 'all' ? Math.max(1, new Set(spend.map((s) => s.date.slice(0, 7))).size) : months.length;
  const kmDriven = currentKm(data) - (data.vehicle.initialKm || 0);
  const [showMonths, setShowMonths] = useState(3);
  const allGroups = groupByMonth(inRange);
  const grouped = allGroups.slice(0, showMonths);

  const open = (s: Spend) => {
    const id = s.ref.id;
    if (s.ref.table === 'fuel') openSheet(() => <FuelForm record={data.fuel.find((x) => x.id === id)} />);
    else if (s.ref.table === 'services') openSheet(() => <ServiceForm record={data.services.find((x) => x.id === id)} />);
    else if (s.ref.table === 'docs') openSheet(() => <DocForm record={data.docs.find((x) => x.id === id)} />);
    else openSheet(() => <ExpenseForm record={data.expenses.find((x) => x.id === id)} />);
  };

  return (
    <Page title="Gastos" subtitle={total ? `Média de ${money0(total / nMonths)} por mês` : 'Quanto o carro custa de verdade'}
      action={<button className="icon-btn" onClick={() => openSheet(() => <ExpenseForm />)} aria-label="Novo gasto"><Plus size={20} /></button>}>
      <div className="tabs-wrap">
        <Segmented value={range} onChange={setRange} options={[{ value: '6', label: '6 meses' }, { value: '12', label: '12 meses' }, { value: 'all', label: 'Tudo' }]} />
      </div>

      {spend.length === 0 ? (
        <Empty icon={<Receipt size={28} />} title="Sem gastos ainda" text="Abastecimentos e serviços entram aqui sozinhos. Lance também estacionamento, lavagem, seguro, multas..."
          action={<Button icon={<Plus size={18} />} onClick={() => openSheet(() => <ExpenseForm />)}>Lançar gasto</Button>} />
      ) : (
        <>
          {range !== 'all' && (
            <Section>
              <Card><MonthBars data={byMonth} /></Card>
            </Section>
          )}
          <Section title="Por categoria">
            <Card>
              <div className="donut-wrap">
                <Donut items={byCat} size={124} />
                <Legend items={byCat.slice(0, 6)} />
              </div>
            </Card>
            {kmDriven > 0 && range === 'all' && (
              <p className="note">Custo total por km rodado desde o cadastro: <b>{money(total / kmDriven)}</b> ({dec(kmDriven / 1000, 1)} mil km).</p>
            )}
          </Section>
          <Section title="Lançamentos">
            {grouped.map(([m, items]) => (
              <div key={m} style={{ marginBottom: 14 }}>
                <div className="tl-year" style={{ margin: '6px 4px 8px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{monthLabel(m, true)}</span><span>{money(items.reduce((a, s) => a + s.amount, 0))}</span>
                </div>
                <List>
                  {items.map((s, i) => {
                    const c = CATEGORY_BY_KEY[s.category];
                    return (
                      <Row key={i} icon={<Icon name={c?.icon ?? 'more'} size={18} />} iconColor={c?.color} title={s.label} chevron={false}
                        subtitle={`${c?.label ?? s.category} · ${dateShort(s.date)}`} value={money(s.amount)} onClick={() => open(s)} />
                    );
                  })}
                </List>
              </div>
            ))}
            {allGroups.length > showMonths && <Button block variant="secondary" onClick={() => setShowMonths((n) => n + 6)}>Ver meses anteriores</Button>}
          </Section>
        </>
      )}
    </Page>
  );
}

function groupByMonth(spend: Spend[]): [string, Spend[]][] {
  const map = new Map<string, Spend[]>();
  for (const s of spend) {
    const k = s.date.slice(0, 7);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(s);
  }
  return [...map.entries()];
}
