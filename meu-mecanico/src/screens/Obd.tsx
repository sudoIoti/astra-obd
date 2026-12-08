import { useState } from 'react';
import { Bluetooth, BluetoothOff, Play, ScanLine, Trash2, Save, Copy, ClipboardPaste, TriangleAlert, Info, CircleCheck, Octagon, Smartphone, Power } from 'lucide-react';
import { useApp, useData } from '../state';
import { Page, Section, Card, Button, List, Row, Field, Input, TextArea, SheetForm, cx } from '../ui/kit';
import { useObd, hasBluetooth, PID_INFO, type Dtcs } from '../obd/useObd';
import { describeDTC } from '../obd/dtc-pt.js';
import { analyze, CAUSES, type Insight } from '../obd/insights.js';
import { db, type Diag } from '../db';
import { currentKm } from '../logic';
import { int, dec, dateShort, parseNum, relative } from '../format';
import { encodeDiag, decodeDiag } from '../backup';

export function ObdScreen() {
  const data = useData();
  const { openSheet, toast, confirm } = useApp();
  const obd = useObd();
  const [dtcs, setDtcs] = useState<Dtcs | null>(null);
  const [reading, setReading] = useState(false);
  const bt = hasBluetooth();
  const connected = obd.state === 'connected';
  const v = obd.values;
  const insights = connected ? analyze(v, dtcs) : [];
  const history = [...data.diags].sort((a, b) => b.date.localeCompare(a.date));

  const read = async () => {
    setReading(true);
    try { setDtcs(await obd.readDTCs()); } catch (e) { toast((e as Error).message); } finally { setReading(false); }
  };

  const snapshot = (): Diag => ({
    vehicleId: data.vehicle.id!, date: new Date().toISOString(), km: currentKm(data), stored: dtcs?.stored ?? [], pending: dtcs?.pending ?? [],
    cleared: false, protocol: obd.protocol, readings: pickReadings(v), notes: obd.demo ? 'Leitura de demonstração' : '',
  });

  return (
    <Page title="Diagnóstico" back subtitle={connected ? <><span className="status-dot" />{obd.adapter} · {obd.protocol}</> : 'Scanner OBD2 via Bluetooth (ELM327)'}
      action={connected ? <button className="icon-btn" onClick={obd.disconnect} aria-label="Desconectar"><Power size={18} /></button> : undefined}>

      {!connected && (
        <Section>
          <Card className="obd-hero">
            <div className={cx('obd-hero__icon', obd.state === 'connecting' && 'pulse')}>{bt ? <Bluetooth size={34} /> : <BluetoothOff size={34} />}</div>
            {obd.state === 'connecting' ? (
              <>
                <h3>Conectando…</h3>
                <p>{obd.status}</p>
              </>
            ) : bt ? (
              <>
                <h3>Conecte o adaptador</h3>
                <p>Plugue o ELM327 na tomada OBD (embaixo do volante), ligue a ignição e toque em conectar.</p>
                <Button block icon={<Bluetooth size={18} />} onClick={() => obd.connect(false)}>Conectar via Bluetooth</Button>
              </>
            ) : (
              <>
                <h3>Bluetooth indisponível aqui</h3>
                <p>No iPhone, o Safari não permite Bluetooth em sites. Use o app gratuito <b>Bluefy</b>: abra este mesmo endereço nele, faça o diagnóstico e traga o resultado com o código de transferência.</p>
                <Button block icon={<Copy size={18} />} onClick={async () => {
                  await navigator.clipboard?.writeText(location.origin + location.pathname + '#obd').catch(() => {});
                  toast('Endereço copiado. Cole no Bluefy');
                }}>Copiar endereço para o Bluefy</Button>
              </>
            )}
            {obd.state === 'error' && <p style={{ color: 'var(--bad)', marginTop: 14, marginBottom: 0 }}>{obd.error}</p>}
            {obd.state !== 'connecting' && (
              <div className="btn-row mt12">
                <Button variant="secondary" small icon={<Play size={15} />} onClick={() => obd.connect(true)}>Demonstração</Button>
                <Button variant="secondary" small icon={<ClipboardPaste size={15} />} onClick={() => openSheet(() => <ImportDiag />)}>Importar código</Button>
              </div>
            )}
          </Card>
          {!bt && (
            <p className="note"><Smartphone size={12} style={{ verticalAlign: -1 }} /> O adaptador precisa ser BLE 4.0 (os modelos Wi-Fi ou Bluetooth clássico não funcionam no iPhone). Não pareie pelos Ajustes: o Bluefy mostra a lista na hora de conectar.</p>
          )}
        </Section>
      )}

      {connected && (
        <>
          <Section title="Ao vivo">
            <div className="gauges">
              <ArcGauge label="Rotação" value={v[0x0c]} max={7000} unit="rpm" warnFrom={5800} />
              <ArcGauge label="Temp. do motor" value={v[0x05]} max={130} min={40} unit="°C" warnFrom={104} />
            </div>
            <div className="minis">
              {v[0x0d] != null && <Mini label="Velocidade" value={`${int(v[0x0d])} km/h`} />}
              {v.battery != null && <Mini label="Bateria" value={`${dec(v.battery)} V`} />}
              {[0x04, 0x11, 0x0b, 0x0f, 0x06, 0x07, 0x0e, 0x14].filter((p) => v[p] != null).map((p) => (
                <Mini key={p} label={SHORT[p] ?? PID_INFO[p].name} value={`${dec(v[p], PID_INFO[p].unit === 'V' ? 2 : 0)} ${PID_INFO[p].unit}`} />
              ))}
            </div>
          </Section>

          <Section title="Códigos de erro">
            {!dtcs ? (
              <Button block icon={<ScanLine size={18} />} onClick={read} disabled={reading}>{reading ? 'Lendo…' : 'Ler códigos de erro'}</Button>
            ) : (
              <>
                <DtcList dtcs={dtcs} />
                <div className="btn-row mt12">
                  <Button variant="secondary" small icon={<ScanLine size={15} />} onClick={read} disabled={reading}>Ler de novo</Button>
                  {(dtcs.stored.length > 0 || dtcs.pending.length > 0) && (
                    <Button variant="secondary" small icon={<Trash2 size={15} />} onClick={async () => {
                      if (!(await confirm({ title: 'Apagar os códigos?', message: 'Faça com o motor desligado e a ignição ligada. Isso apaga a luz de injeção e zera os monitores de emissão; se o defeito continuar, o código volta.', ok: 'Apagar', danger: true }))) return;
                      try {
                        await obd.clearDTCs();
                        await db.diags.add({ ...snapshot(), cleared: true });
                        toast('Códigos apagados e salvos no histórico');
                        setDtcs({ stored: [], pending: [] });
                      } catch (e) { toast((e as Error).message); }
                    }}>Apagar</Button>
                  )}
                </div>
                <div className="btn-row mt12">
                  <Button small icon={<Save size={15} />} onClick={async () => { await db.diags.add(snapshot()); toast('Diagnóstico salvo no histórico'); }}>Salvar</Button>
                  {!window.matchMedia('(display-mode: standalone)').matches && (
                    <Button variant="secondary" small icon={<Copy size={15} />} onClick={async () => {
                      await navigator.clipboard.writeText(encodeDiag(snapshot()));
                      toast('Código copiado. Cole no app instalado');
                    }}>Copiar p/ app</Button>
                  )}
                </div>
              </>
            )}
          </Section>

          {insights.length > 0 && (
            <Section title="Recomendações">
              <div className="list"><Insights items={insights} /></div>
            </Section>
          )}
        </>
      )}

      <Section title="Histórico">
        {history.length === 0 ? (
          <p className="muted" style={{ padding: '0 4px', fontSize: 14 }}>Os diagnósticos salvos aparecem aqui, com data, km e códigos.</p>
        ) : (
          <List>
            {history.map((d) => (
              <Row key={d.id} onClick={() => openSheet(() => <DiagDetail diag={d} />)}
                icon={d.stored.length ? <TriangleAlert size={18} /> : <CircleCheck size={18} />} iconColor={d.stored.length && !d.cleared ? 'var(--bad)' : 'var(--ok)'}
                title={d.stored.length || d.pending.length ? [...d.stored, ...d.pending].join(', ') : 'Sem códigos'}
                subtitle={`${dateShort(d.date.slice(0, 10))}${d.km ? ` · ${int(d.km)} km` : ''}${d.cleared ? ' · apagados' : ''}`} />
            ))}
          </List>
        )}
      </Section>
    </Page>
  );
}

const SHORT: Record<number, string> = { 0x04: 'Carga', 0x11: 'Borboleta', 0x0b: 'MAP', 0x0f: 'Ar admissão', 0x06: 'Corr. curta', 0x07: 'Corr. longa', 0x0e: 'Avanço', 0x14: 'Sonda O2' };

function pickReadings(v: Record<string, number>) {
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v)) if (!k.startsWith('_') && Number.isFinite(val)) out[k] = Math.round(val * 100) / 100;
  return out;
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div className="mini"><span>{label}</span><b>{value}</b></div>;
}

function ArcGauge({ label, value, max, min = 0, unit, warnFrom }: { label: string; value?: number; max: number; min?: number; unit: string; warnFrom: number }) {
  const r = 52, cx0 = 70, cy0 = 70;
  const frac = value == null ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min)));
  const arc = (f: number) => {
    const a = Math.PI * (1 - f);
    return `${cx0 + r * Math.cos(a)},${cy0 - r * Math.sin(a)}`;
  };
  const len = Math.PI * r;
  const warn = value != null && value >= warnFrom;
  return (
    <div className="gauge">
      <svg viewBox="0 0 140 84">
        <defs>
          <linearGradient id={`g-${label}`} x1="0" x2="1">
            <stop offset="0" stopColor="#5b8cff" />
            <stop offset="0.6" stopColor="#ff8a3d" />
            <stop offset="1" stopColor="#ff3d6e" />
          </linearGradient>
        </defs>
        <path d={`M${arc(0)} A${r},${r} 0 0 1 ${arc(1)}`} className="gauge__track" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d={`M${arc(0)} A${r},${r} 0 0 1 ${arc(1)}`} stroke={warn ? 'var(--bad)' : `url(#g-${label})`} strokeWidth="10" fill="none" strokeLinecap="round"
          strokeDasharray={len} strokeDashoffset={len * (1 - frac)} style={{ transition: 'stroke-dashoffset 0.4s' }} />
      </svg>
      <div className="gauge__val" style={warn ? { color: 'var(--bad)' } : undefined}>{value == null ? '—' : int(value)}</div>
      <div className="gauge__unit">{unit}</div>
      <div className="gauge__name">{label}</div>
    </div>
  );
}

export function DtcList({ dtcs }: { dtcs: Dtcs }) {
  const all = [...dtcs.stored.map((c) => ({ c, pending: false })), ...dtcs.pending.filter((c) => !dtcs.stored.includes(c)).map((c) => ({ c, pending: true }))];
  if (!all.length) {
    return (
      <div className="allgood">
        <span className="allgood__icon"><CircleCheck size={24} /></span>
        <div><strong>Nenhum código de erro</strong><span>A central do motor não tem falhas registradas.</span></div>
      </div>
    );
  }
  return (
    <div className="list">
      {all.map(({ c, pending }) => (
        <div key={c + pending} className="dtc">
          <div className="dtc__head">
            <span className={cx('dtc__code', pending && 'dtc__code--pending')}>{c}</span>
            <span className="dtc__desc">{describeDTC(c)}</span>
          </div>
          {pending && <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Pendente: detectado uma vez, ainda não confirmado.</div>}
          {CAUSES[c] && <ul>{CAUSES[c].map((x) => <li key={x}>{x}</li>)}</ul>}
        </div>
      ))}
    </div>
  );
}

function Insights({ items }: { items: Insight[] }) {
  return (
    <>
      {items.map((it, i) => (
        <div key={i} className={cx('insight', `insight--${it.level}`)}>
          <span className="insight__icon">{it.level === 'danger' ? <Octagon size={17} /> : it.level === 'warn' ? <TriangleAlert size={17} /> : it.level === 'ok' ? <CircleCheck size={17} /> : <Info size={17} />}</span>
          <div><strong>{it.title}</strong><p>{it.detail}</p></div>
        </div>
      ))}
    </>
  );
}

function DiagDetail({ diag }: { diag: Diag }) {
  const { closeSheet, toast, confirm } = useApp();
  const [notes, setNotes] = useState(diag.notes);
  const [cleared, setCleared] = useState(diag.cleared);
  const ins = analyze(Object.fromEntries(Object.entries(diag.readings ?? {}).map(([k, v]) => [/^\d+$/.test(k) ? Number(k) : k, v])) as Record<string, number>, { stored: diag.stored, pending: diag.pending })
    .filter((i) => i.level !== 'ok');
  const r = diag.readings ?? {};
  return (
    <SheetForm title={`Diagnóstico ${dateShort(diag.date.slice(0, 10))}`} onSave={async () => {
      await db.diags.update(diag.id!, { notes, cleared });
      closeSheet();
      toast('Salvo');
    }} onDelete={async () => {
      if (!(await confirm({ title: 'Excluir diagnóstico?', ok: 'Excluir', danger: true }))) return;
      await db.diags.delete(diag.id!);
      closeSheet();
    }}>
      <p className="muted" style={{ marginBottom: 14, fontSize: 14 }}>
        {relative(diag.date.slice(0, 10))}{diag.km ? ` · ${int(diag.km)} km` : ''}{diag.protocol ? ` · ${diag.protocol}` : ''}
      </p>
      <DtcList dtcs={{ stored: diag.stored, pending: diag.pending }} />
      {ins.length > 0 && <div className="list mt12"><Insights items={ins} /></div>}
      {Object.keys(r).length > 0 && (
        <div className="minis" style={{ marginBottom: 16 }}>
          {Object.entries(r).map(([k, val]) => {
            const info = /^\d+$/.test(k) ? PID_INFO[Number(k)] : k === 'battery' ? { name: 'Bateria', unit: 'V' } : null;
            return info ? <Mini key={k} label={info.name} value={`${dec(val, info.unit === 'V' ? 1 : 0)} ${info.unit}`} /> : null;
          })}
        </div>
      )}
      <div className="toggle-row mt12" role="button" onClick={() => setCleared(!cleared)}>
        <span className="toggle-row__text"><span>Códigos apagados / resolvidos</span><small>Tira o alerta do painel</small></span>
        <span className={cx('switch', cleared && 'on')}><span /></span>
      </div>
      <Field label="O que foi feito"><TextArea value={notes} onChange={setNotes} placeholder="Ex.: troquei a sonda lambda, mangueira de vácuo…" /></Field>
    </SheetForm>
  );
}

function ImportDiag() {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const [code, setCode] = useState('');
  const [km, setKm] = useState(String(currentKm(data)));
  return (
    <SheetForm title="Importar diagnóstico" saveLabel="Importar" canSave={code.includes('MM1:')} onSave={async () => {
      try {
        const d = decodeDiag(code) as unknown as Diag;
        await db.diags.add({
          vehicleId: data.vehicle.id!, date: String(d.date || new Date().toISOString()), km: parseNum(km) || d.km, stored: d.stored ?? [], pending: d.pending ?? [],
          cleared: Boolean(d.cleared), protocol: d.protocol, readings: d.readings, notes: d.notes ?? '',
        });
        closeSheet();
        toast('Diagnóstico importado');
      } catch (e) { toast((e as Error).message); }
    }}>
      <div className="tipbox"><Info size={18} /><span>No Bluefy, depois de ler os códigos, toque em <b>Copiar p/ o app</b>. Depois cole o código aqui.</span></div>
      <Field label="Código">
        <TextArea value={code} onChange={setCode} placeholder="MM1:…" />
      </Field>
      <Button variant="secondary" small icon={<ClipboardPaste size={15} />} onClick={async () => {
        try { setCode(await navigator.clipboard.readText()); } catch { toast('Toque e segure no campo para colar'); }
      }}>Colar</Button>
      <div className="spacer" />
      <Field label="Km do carro"><Input value={km} onChange={setKm} inputMode="numeric" suffix="km" /></Field>
    </SheetForm>
  );
}
