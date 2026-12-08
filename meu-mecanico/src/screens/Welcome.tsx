import { useState } from 'react';
import { Wrench, Fuel, FileCheck, Bluetooth, ChevronLeft } from 'lucide-react';
import { Logo } from '../ui/CarArt';
import { Button, Field, Input, Segmented } from '../ui/kit';
import { createVehicle } from '../forms/forms';
import { loadDemo } from '../demo-data';
import { parseNum } from '../format';
import type { Vehicle } from '../db';

export function Welcome({ onDone }: { onDone: (id: number) => void }) {
  const [step, setStep] = useState<'intro' | 'car'>('intro');
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState({ make: 'Chevrolet', model: 'Astra', version: '2.0 Flex', year: '', plate: '', nickname: '', km: '', fuel: 'flex' as Vehicle['fuel'] });
  const set = (k: keyof typeof v, val: string) => setV((o) => ({ ...o, [k]: val }));

  if (step === 'intro') {
    return (
      <div className="welcome page">
        <Logo size={88} className="welcome__logo" />
        <h1>Seu carro,<br /><span>sempre em dia.</span></h1>
        <p>Manutenção, consumo, gastos e documentos num só lugar. Com diagnóstico OBD2 pelo Bluetooth.</p>
        <div className="feat"><span className="feat__icon"><Wrench size={22} /></span><div><b>Plano de manutenção</b><span>Avisa a hora do óleo, correia, velas, filtros…</span></div></div>
        <div className="feat"><span className="feat__icon" style={{ '--c': '#3ddc97' } as React.CSSProperties}><Fuel size={22} /></span><div><b>Consumo real</b><span>km/L por combustível e etanol × gasolina</span></div></div>
        <div className="feat"><span className="feat__icon" style={{ '--c': '#b07cff' } as React.CSSProperties}><FileCheck size={22} /></span><div><b>Vencimentos</b><span>IPVA, licenciamento, seguro e multas</span></div></div>
        <div className="feat"><span className="feat__icon" style={{ '--c': '#5b8cff' } as React.CSSProperties}><Bluetooth size={22} /></span><div><b>Scanner OBD2</b><span>Lê e apaga códigos de erro com o ELM327</span></div></div>
        <div className="welcome__cta">
          <Button block onClick={() => setStep('car')}>Cadastrar meu carro</Button>
          <Button block variant="ghost" disabled={busy} onClick={async () => { setBusy(true); onDone(await loadDemo()); }}>Explorar com dados de exemplo</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="welcome page page--pushed">
      <button className="back-btn link-btn" style={{ display: 'flex', alignItems: 'center', marginLeft: -8 }} onClick={() => setStep('intro')}><ChevronLeft size={24} />Voltar</button>
      <h1 style={{ marginTop: 12 }}>Seu carro</h1>
      <p style={{ marginBottom: 22 }}>Já deixei pronto para o Astra. É só conferir.</p>
      <div className="field-row">
        <Field label="Marca"><Input value={v.make} onChange={(x) => set('make', x)} /></Field>
        <Field label="Modelo"><Input value={v.model} onChange={(x) => set('model', x)} /></Field>
      </div>
      <div className="field-row">
        <Field label="Versão"><Input value={v.version} onChange={(x) => set('version', x)} /></Field>
        <Field label="Ano"><Input value={v.year} onChange={(x) => set('year', x)} inputMode="numeric" placeholder="2009" /></Field>
      </div>
      <Field label="Combustível">
        <Segmented value={v.fuel} onChange={(x) => setV((o) => ({ ...o, fuel: x }))} options={[{ value: 'flex', label: 'Flex' }, { value: 'gasolina', label: 'Gasolina' }, { value: 'etanol', label: 'Etanol' }]} />
      </Field>
      <Field label="Quilometragem atual" hint="Está no painel. Dá para atualizar depois.">
        <Input value={v.km} onChange={(x) => set('km', x)} inputMode="numeric" suffix="km" placeholder="Ex.: 145000" />
      </Field>
      <div className="field-row">
        <Field label="Placa"><Input value={v.plate} onChange={(x) => set('plate', x.toUpperCase())} placeholder="ABC1D23" maxLength={8} /></Field>
        <Field label="Apelido"><Input value={v.nickname} onChange={(x) => set('nickname', x)} placeholder="Opcional" /></Field>
      </div>
      <div className="welcome__cta">
        <Button block disabled={busy || !v.model.trim()} onClick={async () => {
          setBusy(true);
          const id = await createVehicle({
            nickname: v.nickname.trim(), make: v.make.trim(), model: v.model.trim(), version: v.version.trim(), year: parseNum(v.year) || new Date().getFullYear(),
            plate: v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase(), color: '', fuel: v.fuel, tankL: 52, initialKm: parseNum(v.km), createdAt: new Date().toISOString(),
          });
          onDone(id);
        }}>Começar</Button>
      </div>
    </div>
  );
}
