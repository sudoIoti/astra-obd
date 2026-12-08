import { useEffect, useRef, useState } from 'react';
import {
  FileCheck, Bell, BellRing, Bluetooth, Car, Database, Moon, CalendarPlus, Info, Plus, Download, Upload, Trash2, Check, CarFront, Sparkles,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp, useData } from '../state';
import { Page, Section, List, Row, Empty, Button, StatusPill, Segmented, Plate, Card } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { db, getSetting, setSetting, deleteVehicle } from '../db';
import { docStatus, reminderStatus, currentKm, alerts } from '../logic';
import { DOC_BY_KEY } from '../catalog';
import { money, dateShort, int, relative, dateLong } from '../format';
import { DocForm, ReminderForm, VehicleForm, createNextYear } from '../forms/forms';
import { backupNow, importAll, buildICS, shareOrDownload } from '../backup';
import { applyTheme, type ThemePref } from '../theme';
import { loadDemo } from '../demo-data';

export function More() {
  const data = useData();
  const { push, openSheet } = useApp();
  const pendingDocs = data.docs.filter((d) => !d.paid && docStatus(d).status !== 'ok').length;
  const km = currentKm(data);
  const openRem = data.reminders.filter((r) => !r.done && reminderStatus(r, km) !== 'ok').length;
  const lastDiag = [...data.diags].sort((a, b) => b.date.localeCompare(a.date))[0];
  const lastBackup = useLiveQuery(() => getSetting<string | null>('lastBackup', null), []);
  const nVehicles = useLiveQuery(() => db.vehicles.count(), []) ?? 1;
  const pushOn = useLiveQuery(() => getSetting('pushEnabled', false), []);

  return (
    <Page title="Mais">
      <Section>
        <List>
          <Row icon={<FileCheck size={19} />} iconColor="#b07cff" title="Documentos e vencimentos" subtitle="IPVA, licenciamento, seguro, multas"
            value={pendingDocs ? <StatusPill status="soon" label={`${pendingDocs} pendente${pendingDocs > 1 ? 's' : ''}`} /> : undefined} onClick={() => push('docs')} />
          <Row icon={<Bell size={19} />} iconColor="#f5c542" title="Lembretes" subtitle="Por data ou quilometragem"
            value={openRem ? <StatusPill status="soon" label={String(openRem)} /> : undefined} onClick={() => push('reminders')} />
          <Row icon={<BellRing size={19} />} iconColor="#ff8a3d" title="Notificações e automação" subtitle={pushOn ? 'Ligadas' : 'Avisos no celular e abastecimento automático'} onClick={() => push('notify')} />
          <Row icon={<Bluetooth size={19} />} iconColor="#5b8cff" title="Diagnóstico OBD2" subtitle={lastDiag ? `Último: ${relative(lastDiag.date.slice(0, 10))}` : 'Scanner Bluetooth ELM327'} onClick={() => push('obd')} />
        </List>
      </Section>
      <Section title="Carro">
        <List>
          <Row icon={<Car size={19} />} iconColor="#ff8a3d" title={`${data.vehicle.model} ${data.vehicle.version}`} subtitle={`${data.vehicle.year} · ${int(km)} km`} onClick={() => push('vehicle')} />
          <Row icon={<CarFront size={19} />} iconColor="#2ec4b6" title="Meus carros" subtitle={nVehicles > 1 ? `${nVehicles} carros` : 'Adicionar outro carro'} onClick={() => push('vehicles')} />
        </List>
      </Section>
      <Section title="Dados">
        <List>
          <Row icon={<Database size={19} />} iconColor="#34d399" title="Backup e restauração" subtitle={lastBackup ? `Último backup ${relative(lastBackup.slice(0, 10))}` : 'Nenhum backup feito ainda'} onClick={() => push('backup')} />
          <Row icon={<CalendarPlus size={19} />} iconColor="#ff5c7a" title="Adicionar ao Calendário" subtitle="Vencimentos e trocas com alerta 3 dias antes" onClick={async () => {
            await shareOrDownload('meu-mecanico.ics', buildICS(data), 'text/calendar');
          }} />
          <Row icon={<Moon size={19} />} iconColor="#9aa5b8" title="Aparência" onClick={() => openSheet(() => <ThemeSheet />)} />
        </List>
      </Section>
      <Section>
        <List>
          <Row icon={<Info size={19} />} iconColor="#7d8597" title="Sobre o app" subtitle="Seus dados ficam só neste aparelho" onClick={() => push('about')} />
        </List>
      </Section>
      <div className="spacer" />
    </Page>
  );
}

function ThemeSheet() {
  const { closeSheet } = useApp();
  const [pref, setPref] = useState<ThemePref>('system');
  useEffect(() => { getSetting<ThemePref>('theme', 'system').then(setPref); }, []);
  return (
    <div className="sheet__plain">
      <div className="sheet__header" style={{ padding: '6px 0 14px' }}><span /><strong>Aparência</strong><button className="link-btn link-btn--strong" onClick={closeSheet}>OK</button></div>
      <Segmented value={pref} onChange={(v) => { setPref(v); setSetting('theme', v); applyTheme(v); }}
        options={[{ value: 'system', label: 'Automático' }, { value: 'dark', label: 'Escuro' }, { value: 'light', label: 'Claro' }]} />
      <p className="note">No automático, segue o modo claro/escuro do iPhone.</p>
    </div>
  );
}

/* ---------------- Documentos ---------------- */

export function Docs() {
  const data = useData();
  const { openSheet, toast } = useApp();
  const pending = data.docs.filter((d) => !d.paid).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const paid = data.docs.filter((d) => d.paid).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const totalPending = pending.reduce((a, d) => a + d.amount, 0);
  return (
    <Page title="Documentos" back subtitle={pending.length ? `${pending.length} em aberto · ${money(totalPending)}` : 'Vencimentos do carro'}
      action={<button className="icon-btn" onClick={() => openSheet(() => <DocForm />)} aria-label="Novo"><Plus size={20} /></button>}>
      {data.docs.length === 0 ? (
        <Empty icon={<FileCheck size={28} />} title="Nada cadastrado" text="Cadastre IPVA, licenciamento e seguro para ser avisado antes de vencer."
          action={<Button icon={<Plus size={18} />} onClick={() => openSheet(() => <DocForm />)}>Adicionar vencimento</Button>} />
      ) : (
        <>
          {pending.length > 0 && (
            <Section title="Em aberto">
              <List>
                {pending.map((d) => {
                  const s = docStatus(d);
                  return (
                    <Row key={d.id} icon={<Icon name={DOC_BY_KEY[d.type]?.icon ?? 'file'} size={19} />} iconColor={s.status === 'overdue' ? 'var(--bad)' : s.status === 'soon' ? 'var(--soon)' : '#b07cff'}
                      title={d.title} subtitle={`${s.days < 0 ? `Venceu ${dateShort(d.dueDate)}` : `Vence ${dateShort(d.dueDate)}`}${d.amount ? ` · ${money(d.amount)}` : ''}`}
                      value={<button className="btn btn--secondary btn--small" onClick={async (e) => {
                        e.stopPropagation();
                        await db.docs.update(d.id!, { paid: true, paidAt: new Date().toISOString().slice(0, 10) });
                        if (d.repeatYearly) await createNextYear(d);
                        toast(d.repeatYearly ? 'Pago! Já criei o do próximo ano' : 'Marcado como pago');
                      }}><Check size={15} />Pago</button>}
                      onClick={() => openSheet(() => <DocForm record={d} />)} chevron={false} />
                  );
                })}
              </List>
            </Section>
          )}
          {paid.length > 0 && (
            <Section title="Pagos">
              <List>
                {paid.map((d) => (
                  <Row key={d.id} icon={<Icon name={DOC_BY_KEY[d.type]?.icon ?? 'file'} size={19} />} iconColor="var(--ok)" title={d.title}
                    subtitle={`Pago ${d.paidAt ? dateShort(d.paidAt) : ''}`} value={d.amount ? money(d.amount) : undefined} onClick={() => openSheet(() => <DocForm record={d} />)} />
                ))}
              </List>
            </Section>
          )}
        </>
      )}
    </Page>
  );
}

/* ---------------- Lembretes ---------------- */

export function Reminders() {
  const data = useData();
  const { openSheet } = useApp();
  const km = currentKm(data);
  const open = data.reminders.filter((r) => !r.done);
  const done = data.reminders.filter((r) => r.done);
  const row = (r: (typeof data.reminders)[number]) => {
    const st = reminderStatus(r, km);
    const when = [r.dueDate ? dateShort(r.dueDate) : '', r.dueKm ? `${int(r.dueKm)} km` : ''].filter(Boolean).join(' ou ');
    return (
      <Row key={r.id} icon={<Bell size={18} />} iconColor={r.done ? 'var(--ok)' : st === 'overdue' ? 'var(--bad)' : st === 'soon' ? 'var(--soon)' : '#f5c542'}
        title={r.title} subtitle={when || r.notes} value={!r.done && st !== 'ok' ? <StatusPill status={st} label={st === 'overdue' ? 'Vencido' : 'Em breve'} /> : undefined}
        onClick={() => openSheet(() => <ReminderForm record={r} />)} />
    );
  };
  return (
    <Page title="Lembretes" back action={<button className="icon-btn" onClick={() => openSheet(() => <ReminderForm />)} aria-label="Novo"><Plus size={20} /></button>}>
      {data.reminders.length === 0 ? (
        <Empty icon={<Bell size={28} />} title="Nenhum lembrete" text="Calibrar pneus, trocar palhetas, revisar o estepe... o que vier antes: data ou km."
          action={<Button icon={<Plus size={18} />} onClick={() => openSheet(() => <ReminderForm />)}>Criar lembrete</Button>} />
      ) : (
        <>
          {open.length > 0 && <Section title="Ativos"><List>{open.map(row)}</List></Section>}
          {done.length > 0 && <Section title="Concluídos"><List>{done.map(row)}</List></Section>}
        </>
      )}
    </Page>
  );
}

/* ---------------- Carro ---------------- */

export function VehicleScreen() {
  const data = useData();
  const { openSheet } = useApp();
  const v = data.vehicle;
  const km = currentKm(data);
  const al = alerts(data);
  return (
    <Page title="Meu carro" back action={<button className="link-btn link-btn--strong" onClick={() => openSheet(() => <VehicleForm record={v} />)}>Editar</button>}>
      <Section>
        <Card>
          {v.photo && <img src={v.photo} alt="" style={{ borderRadius: 16, marginBottom: 14, width: '100%', aspectRatio: '16/10', objectFit: 'cover' }} />}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div className="muted" style={{ fontSize: 14 }}>{v.make}</div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{v.model} {v.version}</div>
              {v.nickname && <div className="muted">“{v.nickname}”</div>}
            </div>
            <Plate plate={v.plate} />
          </div>
          <div className="mt16">
            <div className="kv"><span>Ano</span><b>{v.year || '—'}</b></div>
            <div className="kv"><span>Cor</span><b>{v.color || '—'}</b></div>
            <div className="kv"><span>Combustível</span><b style={{ textTransform: 'capitalize' }}>{v.fuel}</b></div>
            <div className="kv"><span>Tanque</span><b>{v.tankL ? `${v.tankL} L` : '—'}</b></div>
            <div className="kv"><span>Hodômetro</span><b>{int(km)} km</b></div>
            <div className="kv"><span>Rodados desde o cadastro</span><b>{int(km - v.initialKm)} km</b></div>
            <div className="kv"><span>No app desde</span><b>{dateLong(v.createdAt.slice(0, 10))}</b></div>
          </div>
        </Card>
      </Section>
      <Section title="Números">
        <div className="grid2">
          <Card><div className="stat"><small>Serviços</small><strong>{data.services.length}</strong></div></Card>
          <Card><div className="stat"><small>Abastecimentos</small><strong>{data.fuel.length}</strong></div></Card>
          <Card><div className="stat"><small>Diagnósticos</small><strong>{data.diags.length}</strong></div></Card>
          <Card><div className="stat"><small>Pendências</small><strong>{al.length}</strong></div></Card>
        </div>
      </Section>
    </Page>
  );
}

export function Vehicles() {
  const { vehicleId, setVehicleId, openSheet, confirm, toast, pop } = useApp();
  const list = useLiveQuery(() => db.vehicles.toArray(), []) ?? [];
  return (
    <Page title="Meus carros" back action={<button className="icon-btn" onClick={() => openSheet(() => <VehicleForm onSaved={(id) => setVehicleId(id)} />)} aria-label="Novo"><Plus size={20} /></button>}>
      <Section>
        <List>
          {list.map((v) => (
            <Row key={v.id} icon={<Car size={19} />} iconColor={v.id === vehicleId ? 'var(--accent)' : '#7d8597'} title={`${v.model} ${v.version}`}
              subtitle={`${v.nickname ? `${v.nickname} · ` : ''}${v.year}${v.plate ? ` · ${v.plate}` : ''}`}
              value={v.id === vehicleId ? <StatusPill status="ok" label="Ativo" /> : undefined}
              onClick={() => { setVehicleId(v.id!); pop(); }} />
          ))}
        </List>
      </Section>
      {list.length > 1 && (
        <Section>
          <Button variant="secondary" block icon={<Trash2 size={18} />} onClick={async () => {
            const v = list.find((x) => x.id === vehicleId);
            if (!v || !(await confirm({ title: `Excluir ${v.model}?`, message: 'Todos os registros deste carro serão apagados.', ok: 'Excluir', danger: true }))) return;
            await deleteVehicle(v.id!);
            const next = list.find((x) => x.id !== v.id)!;
            setVehicleId(next.id!);
            toast('Carro excluído');
          }}>Excluir carro ativo</Button>
        </Section>
      )}
    </Page>
  );
}

/* ---------------- Backup ---------------- */

export function Backup() {
  const { toast, confirm, setVehicleId } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const lastBackup = useLiveQuery(() => getSetting<string | null>('lastBackup', null), []);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => {}); }, []);
  return (
    <Page title="Backup" back subtitle="Seus dados ficam só neste aparelho">
      <Section>
        <Card>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span className="row__icon" style={{ '--c': '#34d399' } as React.CSSProperties}><Database size={19} /></span>
            <div style={{ flex: 1 }}>
              <strong>Faça backup de vez em quando</strong>
              <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
                O app não tem conta nem nuvem: tudo fica guardado no navegador deste iPhone. Se apagar o app ou os dados do Safari, perde tudo. Salve o arquivo de backup no iCloud Drive (Arquivos).
              </p>
              <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                Último backup: <b>{lastBackup ? `${dateShort(lastBackup.slice(0, 10))} (${relative(lastBackup.slice(0, 10))})` : 'nunca'}</b>
                {persisted === true && ' · armazenamento protegido ✓'}
              </p>
            </div>
          </div>
        </Card>
      </Section>
      <Section>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Button block icon={<Download size={18} />} onClick={async () => {
            const r = await backupNow();
            if (r !== 'cancelled') toast('Backup gerado');
          }}>Fazer backup agora</Button>
          <Button block variant="secondary" icon={<Upload size={18} />} onClick={() => fileRef.current?.click()}>Restaurar de um arquivo</Button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (!(await confirm({ title: 'Restaurar backup?', message: 'Os dados atuais deste aparelho serão substituídos pelos do arquivo.', ok: 'Restaurar', danger: true }))) return;
          try {
            const id = await importAll(JSON.parse(await f.text()));
            if (id) setVehicleId(id);
            toast('Backup restaurado');
          } catch (err) {
            toast((err as Error).message || 'Arquivo inválido');
          }
        }} />
      </Section>
      <Section title="Avançado">
        <List>
          <Row icon={<Sparkles size={18} />} iconColor="#b07cff" title="Carregar dados de exemplo" subtitle="Para conhecer o app (cria um carro de demonstração)" onClick={async () => {
            if (!(await confirm({ title: 'Criar carro de exemplo?', message: 'Um segundo carro com dados fictícios será criado. Você pode excluí-lo depois em Meus carros.', ok: 'Criar' }))) return;
            const id = await loadDemo();
            setVehicleId(id);
            toast('Carro de exemplo criado');
          }} />
          <Row icon={<Trash2 size={18} />} iconColor="var(--bad)" title="Apagar todos os dados" onClick={async () => {
            if (!(await confirm({ title: 'Apagar tudo?', message: 'Todos os carros e registros serão apagados deste aparelho. Faça um backup antes.', ok: 'Apagar tudo', danger: true }))) return;
            await db.delete();
            location.reload();
          }} />
        </List>
      </Section>
    </Page>
  );
}

export function About() {
  return (
    <Page title="Sobre" back>
      <Section>
        <Card>
          <p><b>Meu Mecânico</b> organiza tudo do seu carro: manutenção com previsão por km e por tempo, consumo, gastos, documentos e diagnóstico OBD2 via Bluetooth.</p>
          <p className="muted mt12" style={{ fontSize: 14 }}>
            Privacidade: não existe servidor nem conta. Os dados ficam no armazenamento do navegador deste aparelho, e só saem dele quando você exporta um backup.
          </p>
          <p className="muted mt12" style={{ fontSize: 14 }}>
            Os intervalos de manutenção são sugestões para uso urbano severo. Sempre confira o manual do proprietário e a orientação do seu mecânico.
          </p>
        </Card>
      </Section>
      <p className="note center">Versão {__APP_VERSION__}</p>
    </Page>
  );
}
