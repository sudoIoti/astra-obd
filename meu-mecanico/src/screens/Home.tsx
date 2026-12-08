import { Gauge, Fuel, Wrench, Receipt, Bluetooth, ChevronRight, CircleCheck, TriangleAlert, Clock, Pencil, ArrowLeftRight, Share, X, Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp, useData } from '../state';
import { Section, Card, Plate, ProgressRing, StatusPill, cx } from '../ui/kit';
import { CarArt } from '../ui/CarArt';
import { Icon } from '../ui/Icon';
import { currentKm, alerts, allPlanStatus, fuelStats, allSpending, monthKey, today, kmPerDay, describeDue, daysSinceKm } from '../logic';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting } from '../db';
import { dropPending, type PendingFuel } from '../push';
import { parseNum } from '../format';
import { int, money, money0, dec, dateShort } from '../format';
import { OdometerForm, FuelForm, ServiceForm, ExpenseForm, DocForm } from '../forms/forms';
import { db } from '../db';

export function Home() {
  const data = useData();
  const { openSheet, push, setTab } = useApp();
  const v = data.vehicle;
  const km = currentKm(data);
  const al = alerts(data);
  const plans = allPlanStatus(data).filter((p) => p.status !== 'unknown').slice(0, 4);
  const unknownCount = allPlanStatus(data).filter((p) => p.status === 'unknown').length;
  const fs = fuelStats(data.fuel);
  const spend = allSpending(data);
  const thisMonth = spend.filter((s) => monthKey(s.date) === today().slice(0, 7)).reduce((a, s) => a + s.amount, 0);
  const last12 = spend.filter((s) => s.date >= new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)).reduce((a, s) => a + s.amount, 0);
  const kpd = kmPerDay(data);
  const [multi, setMulti] = useState(false);
  useEffect(() => { db.vehicles.count().then((n) => setMulti(n > 1)); }, [v.id]);

  return (
    <div className="page">
      <div style={{ height: 'calc(var(--safe-top) + 12px)' }} />
      <InstallHint />
      <header className="page__head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <p className="page__sub" style={{ marginTop: 0 }}>{greeting()}</p>
          <h1>Meu Mecânico</h1>
        </div>
      </header>

      <div className={cx('hero', v.photo && 'hero--photo')}>
        {v.photo && <div className="hero__photo"><img src={v.photo} alt="" /></div>}
        <div className="hero__top">
          <div>
            <div className="hero__name">{v.nickname || `${v.make}`}{multi && <button className="hero__btn hero__switch" style={{ height: 26, padding: '0 8px', fontSize: 12 }} onClick={() => push('vehicles')}><ArrowLeftRight size={13} />Trocar</button>}</div>
            <div className="hero__model">{v.model}</div>
            <div style={{ opacity: 0.88, fontSize: 14, fontWeight: 600 }}>{[v.version, v.year, v.color].filter(Boolean).join(' · ')}</div>
          </div>
          <Plate plate={v.plate} small />
        </div>
        {!v.photo && <CarArt className="hero__car" />}
        <div className="hero__km-wrap">
          <div className="hero__km-label">Hodômetro</div>
          <div className="hero__km">{int(km)}<small>km</small></div>
          {kpd && <div style={{ fontSize: 13, opacity: 0.85, fontWeight: 600 }}>≈ {int(kpd * 30)} km por mês</div>}
        </div>
        <div className="hero__actions">
          <button className="hero__btn" onClick={() => openSheet(() => <OdometerForm />)}><Gauge size={16} />Atualizar km</button>
          <button className="hero__btn" onClick={() => push('vehicle')}><Pencil size={15} />Detalhes</button>
        </div>
      </div>

      <div className="quick">
        <QuickBtn icon={<Fuel size={24} />} color="#ff8a3d" label="Abastecer" onClick={() => openSheet(() => <FuelForm />)} />
        <QuickBtn icon={<Wrench size={24} />} color="#5b8cff" label="Serviço" onClick={() => openSheet(() => <ServiceForm />)} />
        <QuickBtn icon={<Receipt size={24} />} color="#2ec4b6" label="Gasto" onClick={() => openSheet(() => <ExpenseForm />)} />
        <QuickBtn icon={<Bluetooth size={24} />} color="#8b6cff" label="Diagnóstico" onClick={() => push('obd')} />
      </div>

      <PendingCards />
      {daysSinceKm(data) >= 7 && (
        <div style={{ padding: '0 16px', marginTop: 22 }}>
          <button className="pending" onClick={() => openSheet(() => <OdometerForm />)}>
            <span className="pending__icon"><Gauge size={20} /></span>
            <span className="pending__text"><strong>Qual a quilometragem hoje?</strong><span>{Number.isFinite(daysSinceKm(data)) ? `Última atualização há ${daysSinceKm(data)} dias` : 'Informe para calcular as trocas'}</span></span>
            <ChevronRight size={18} style={{ color: 'var(--text-3)' }} />
          </button>
        </div>
      )}

      <Section title="Atenção">
        {al.length === 0 ? (
          <div className="allgood">
            <span className="allgood__icon"><CircleCheck size={24} /></span>
            <div><strong>Tudo em dia</strong><span>Nenhuma manutenção ou documento pendente.</span></div>
          </div>
        ) : al.slice(0, 5).map((a, i) => (
          <button key={i} className={cx('alert', `alert--${a.status}`)} onClick={() => {
            if (a.kind === 'plan') openSheet(() => <ServiceForm preset={a.keys ?? [a.key!]} />);
            else if (a.kind === 'doc') { const d = data.docs.find((x) => x.id === a.id); openSheet(() => <DocForm record={d} />); }
            else if (a.kind === 'diag') push('obd');
            else push('reminders');
          }}>
            <span className="alert__dot">{a.status === 'overdue' ? <TriangleAlert size={20} /> : a.kind === 'reminder' ? <Bell size={20} /> : <Clock size={20} />}</span>
            <span className="alert__text"><strong>{a.title}</strong><span>{a.detail}</span></span>
            <ChevronRight size={18} style={{ color: 'var(--text-3)' }} />
          </button>
        ))}
      </Section>

      <Section title="Próximas manutenções" action={<button className="link-btn" onClick={() => setTab('maint')}>Ver plano</button>}>
        {plans.length ? (
          <div className="grid2">
            {plans.map((p) => (
              <Card key={p.plan.id} onClick={() => openSheet(() => <ServiceForm preset={[p.plan.typeKey]} />)} style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <ProgressRing value={p.progress} status={p.status} size={46}><Icon name={p.icon} size={18} /></ProgressRing>
                  <StatusPill status={p.status} />
                </div>
                <div style={{ fontWeight: 700, marginTop: 12, fontSize: 15 }}>{p.short}</div>
                <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{describeDue(p)}</div>
              </Card>
            ))}
          </div>
        ) : (
          <Card onClick={() => setTab('maint')}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span className="row__icon"><Wrench size={20} /></span>
              <div style={{ flex: 1 }}>
                <strong>Monte seu plano de manutenção</strong>
                <div className="muted" style={{ fontSize: 14 }}>Informe quando fez a última troca de óleo, correia, velas... ({unknownCount} itens)</div>
              </div>
              <ChevronRight size={18} style={{ color: 'var(--text-3)' }} />
            </div>
          </Card>
        )}
      </Section>

      <Section title="Resumo">
        <div className="grid2">
          <Card onClick={() => setTab('fuel')}>
            <div className="stat">
              <small><Fuel size={14} />Consumo médio</small>
              <strong>{fs.avgKmL ? dec(fs.avgKmL) : '—'}<em>km/L</em></strong>
              <span className="delta">{fs.lastKmL ? `Último tanque: ${dec(fs.lastKmL)} km/L` : 'Complete o tanque 2× para calcular'}</span>
            </div>
          </Card>
          <Card onClick={() => setTab('money')}>
            <div className="stat">
              <small><Receipt size={14} />Gastos no mês</small>
              <strong>{money0(thisMonth)}</strong>
              <span className="delta">12 meses: {money0(last12)}</span>
            </div>
          </Card>
          <Card onClick={() => setTab('fuel')}>
            <div className="stat">
              <small>Custo por km</small>
              <strong>{fs.costPerKm ? money(fs.costPerKm) : '—'}</strong>
              <span className="delta">só combustível</span>
            </div>
          </Card>
          <Card onClick={() => setTab('maint')}>
            <div className="stat">
              <small>Último serviço</small>
              <strong style={{ fontSize: 18 }}>{lastServiceLabel(data)}</strong>
              <span className="delta">{data.services.length} registro{data.services.length === 1 ? '' : 's'}</span>
            </div>
          </Card>
        </div>
      </Section>
      <div className="spacer" />
    </div>
  );
}

function PendingCards() {
  const { openSheet } = useApp();
  const pending = useLiveQuery(() => getSetting<PendingFuel[]>('pendingFuel', []), []) ?? [];
  if (!pending.length) return null;
  return (
    <div style={{ padding: '0 16px', marginTop: 22 }}>
      {pending.map((p) => (
        <div key={p.at} className="pending">
          <span className="pending__icon"><Fuel size={20} /></span>
          <button className="pending__text" onClick={() => openSheet(() => <FuelForm prefill={{ total: parseNum(p.valor), station: p.posto, date: p.at.slice(0, 10), pendingAt: p.at }} />)}>
            <strong>Abastecimento de {p.valor}</strong>
            <span>{p.posto || 'Apple Pay'} · toque para completar</span>
          </button>
          <button className="x" style={{ color: 'var(--text-3)' }} aria-label="Descartar" onClick={() => dropPending(p.at)}><X size={18} /></button>
        </div>
      ))}
    </div>
  );
}

function lastServiceLabel(data: ReturnType<typeof useData>) {
  const s = [...data.services].sort((a, b) => b.date.localeCompare(a.date))[0];
  return s ? dateShort(s.date) : '—';
}

function QuickBtn({ icon, label, onClick, color }: { icon: React.ReactNode; label: string; onClick: () => void; color: string }) {
  return (
    <button className="quick__btn" onClick={onClick}>
      <span className="quick__icon" style={{ '--c': color } as React.CSSProperties}>{icon}</span>
      {label}
    </button>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Dica para instalar na tela de início (iPhone/Safari). */
function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!standalone && ios && !localStorage.getItem('mm-install-dismissed')) setShow(true);
  }, []);
  if (!show) return null;
  return (
    <div className="install">
      <span className="install__icon"><Share size={20} /></span>
      <div>
        <strong>Instale como app</strong>
        <p>Toque em <b>Compartilhar</b> <Share size={13} style={{ verticalAlign: -2 }} /> e depois em <b>Adicionar à Tela de Início</b>.</p>
      </div>
      <button className="x" onClick={() => { localStorage.setItem('mm-install-dismissed', '1'); setShow(false); }} aria-label="Fechar"><X size={18} /></button>
    </div>
  );
}
