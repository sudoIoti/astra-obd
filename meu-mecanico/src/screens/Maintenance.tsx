import { useState } from 'react';
import { Plus, Wrench, SlidersHorizontal, MapPin, Gauge, Image as ImageIcon } from 'lucide-react';
import { useApp, useData } from '../state';
import { Page, Section, Segmented, ProgressRing, StatusPill, Bar, Empty, Button, List } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { allPlanStatus, describeDue, serviceTitle, parseDate, type PlanStatus } from '../logic';
import { SERVICE_BY_KEY } from '../catalog';
import { money, int, dateShort } from '../format';
import { ServiceForm, PlanForm } from '../forms/forms';

export function Maintenance() {
  const data = useData();
  const { openSheet } = useApp();
  const [view, setView] = useState<'plan' | 'history'>('plan');
  const statuses = allPlanStatus(data);
  const known = statuses.filter((s) => s.status !== 'unknown');
  const unknown = statuses.filter((s) => s.status === 'unknown');
  const overdue = statuses.filter((s) => s.status === 'overdue').length;
  const soon = statuses.filter((s) => s.status === 'soon').length;
  const total = data.services.reduce((a, s) => a + s.cost, 0);

  return (
    <Page title="Manutenção"
      subtitle={overdue ? `${overdue} atrasado${overdue > 1 ? 's' : ''}${soon ? ` · ${soon} em breve` : ''}` : soon ? `${soon} item${soon > 1 ? 's' : ''} vence${soon > 1 ? 'm' : ''} em breve` : 'Plano e histórico do seu carro'}
      action={<button className="icon-btn" onClick={() => openSheet(() => <ServiceForm />)} aria-label="Novo serviço"><Plus size={20} /></button>}>
      <div className="tabs-wrap">
        <Segmented value={view} onChange={setView} options={[{ value: 'plan', label: 'Plano' }, { value: 'history', label: `Histórico${data.services.length ? ` (${data.services.length})` : ''}` }]} />
      </div>

      {view === 'plan' ? (
        <>
          {known.length > 0 && (
            <Section title="Acompanhamento">
              <List>{known.map((p) => <PlanRow key={p.plan.id} p={p} />)}</List>
            </Section>
          )}
          {unknown.length > 0 && (
            <Section title="Sem registro ainda">
              <p className="muted" style={{ fontSize: 14, margin: '-4px 4px 12px' }}>
                Toque em um item e registre quando foi feito pela última vez (mesmo que aproximado). A partir daí o app avisa da próxima.
              </p>
              <List>{unknown.map((p) => <PlanRow key={p.plan.id} p={p} />)}</List>
            </Section>
          )}
          <p className="note" style={{ padding: '14px 20px' }}>
            Intervalos sugeridos para uso urbano (severo). Toque no ícone <SlidersHorizontal size={12} style={{ verticalAlign: -1 }} /> de um item para ajustar ao manual do seu carro.
          </p>
        </>
      ) : data.services.length === 0 ? (
        <Empty icon={<Wrench size={28} />} title="Nenhum serviço ainda" text="Registre trocas de óleo, filtros, correia e tudo que fizer no carro."
          action={<Button icon={<Plus size={18} />} onClick={() => openSheet(() => <ServiceForm />)}>Registrar serviço</Button>} />
      ) : (
        <History total={total} />
      )}
    </Page>
  );
}

function PlanRow({ p }: { p: PlanStatus }) {
  const { openSheet } = useApp();
  return (
    <div className="plan" role="button" onClick={() => openSheet(() => <ServiceForm preset={[p.plan.typeKey]} />)}>
      <ProgressRing value={p.status === 'unknown' ? 0 : p.progress} status={p.status} size={46}><Icon name={p.icon} size={19} /></ProgressRing>
      <div className="plan__main">
        <div className="plan__title">
          <span>{p.short}</span>
          {p.status !== 'unknown' && <StatusPill status={p.status} />}
        </div>
        <div className="plan__sub">
          {describeDue(p)}
          {p.last && <> · última em {dateShort(p.last.date)}{p.last.km ? ` (${int(p.last.km)} km)` : ''}</>}
        </div>
        {p.status !== 'unknown' ? <Bar value={p.progress} status={p.status} /> : (
          <span className="muted" style={{ fontSize: 12.5 }}>
            Intervalo: {[p.plan.everyKm ? `${int(p.plan.everyKm)} km` : '', p.plan.everyMonths ? `${p.plan.everyMonths} meses` : ''].filter(Boolean).join(' ou ')}
          </span>
        )}
      </div>
      <button className="icon-btn" style={{ width: 34, height: 34 }} aria-label="Ajustar intervalo"
        onClick={(e) => { e.stopPropagation(); openSheet(() => <PlanForm plan={p.plan} />); }}>
        <SlidersHorizontal size={16} />
      </button>
    </div>
  );
}

function History({ total }: { total: number }) {
  const data = useData();
  const { openSheet } = useApp();
  const sorted = [...data.services].sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km);
  const years = [...new Set(sorted.map((s) => s.date.slice(0, 4)))];
  return (
    <div className="section">
      <div className="grid2" style={{ marginTop: 4 }}>
        <div className="card"><div className="stat"><small>Total investido</small><strong>{money(total)}</strong></div></div>
        <div className="card"><div className="stat"><small>Serviços</small><strong>{sorted.length}</strong></div></div>
      </div>
      {years.map((y) => {
        const list = sorted.filter((s) => s.date.startsWith(y));
        return (
          <div key={y}>
            <div className="tl-year">{y} · {money(list.reduce((a, s) => a + s.cost, 0))}</div>
            <div className="list">
              {list.map((s) => {
                const d = parseDate(s.date);
                return (
                  <button key={s.id} className="tl-item" onClick={() => openSheet(() => <ServiceForm record={s} />)}>
                    <div className="tl-date"><b>{d.getDate()}</b><span>{dateShort(s.date).split(' ')[1]}</span></div>
                    <div className="tl-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{serviceTitle(s)}</strong>
                        {s.cost > 0 && <span className="tl-cost">{money(s.cost)}</span>}
                      </div>
                      <div className="tl-meta">
                        {s.km ? <><Gauge size={12} style={{ verticalAlign: -1 }} /> {int(s.km)} km</> : null}
                        {s.shop ? <> · <MapPin size={12} style={{ verticalAlign: -1 }} /> {s.shop}</> : null}
                        {s.photos?.length ? <> · <ImageIcon size={12} style={{ verticalAlign: -1 }} /> {s.photos.length}</> : null}
                      </div>
                      {(s.items.length > 1 || s.title) && (
                        <div className="tl-tags">
                          {s.items.map((k) => <span key={k} className="tag"><Icon name={SERVICE_BY_KEY[k]?.icon ?? 'wrench'} size={11} />{SERVICE_BY_KEY[k]?.short ?? k}</span>)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
