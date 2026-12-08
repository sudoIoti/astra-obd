import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { db, type Service, type FuelLog, type Expense, type CarDoc, type Reminder, type Plan, type Vehicle, type FuelKind } from '../db';
import { useApp, useData } from '../state';
import { SheetForm, Field, Input, TextArea, Segmented, Toggle, Chips, Photos } from '../ui/kit';
import { Icon } from '../ui/Icon';
import { SERVICE_TYPES, SERVICE_BY_KEY, EXPENSE_CATEGORIES, DOC_TYPES, DOC_BY_KEY } from '../catalog';
import { today, currentKm, addMonths } from '../logic';
import { parseNum, money, dec, km as fmtKm, int } from '../format';
import { dropPending } from '../push';

const numStr = (n?: number) => (n ? String(n).replace('.', ',') : '');

function useDelete(table: 'services' | 'fuel' | 'expenses' | 'docs' | 'reminders' | 'odometer' | 'diags', id?: number, what = 'este registro') {
  const { confirm, closeSheet, toast } = useApp();
  if (!id) return undefined;
  return async () => {
    if (!(await confirm({ title: `Excluir ${what}?`, message: 'Essa ação não pode ser desfeita.', ok: 'Excluir', danger: true }))) return;
    await db.table(table).delete(id);
    closeSheet();
    toast('Excluído');
  };
}

/* ---------------- Quilometragem ---------------- */

export function OdometerForm() {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const cur = currentKm(data);
  const [km, setKm] = useState('');
  const [date, setDate] = useState(today());
  const n = parseNum(km);
  return (
    <SheetForm title="Atualizar km" canSave={n > 0} onSave={async () => {
      await db.odometer.add({ vehicleId: data.vehicle.id!, date, km: n, source: 'manual' });
      closeSheet();
      toast('Quilometragem atualizada');
    }}>
      <Field label="Hodômetro" hint={`Última leitura: ${fmtKm(cur)}${n && n < cur ? ' · o valor é menor que o último' : ''}`}>
        <Input value={km} onChange={setKm} inputMode="numeric" suffix="km" placeholder={int(cur)} autoFocus />
      </Field>
      <Field label="Data"><Input type="date" value={date} onChange={setDate} /></Field>
      <div className="tipbox"><Info size={18} /><span>Atualizar o km de vez em quando deixa as previsões de troca mais precisas. Abastecimentos e serviços também atualizam o km.</span></div>
    </SheetForm>
  );
}

/* ---------------- Serviço / manutenção ---------------- */

export function ServiceForm({ record, preset }: { record?: Service; preset?: string[] }) {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const [items, setItems] = useState<string[]>(record?.items ?? preset ?? []);
  const [title, setTitle] = useState(record?.title ?? '');
  const [date, setDate] = useState(record?.date ?? today());
  const [km, setKm] = useState(record ? String(record.km || '') : String(currentKm(data) || ''));
  const [cost, setCost] = useState(numStr(record?.cost));
  const [shop, setShop] = useState(record?.shop ?? '');
  const [notes, setNotes] = useState(record?.notes ?? '');
  const [photos, setPhotos] = useState<string[]>(record?.photos ?? []);
  const [showAll, setShowAll] = useState(false);
  const onDelete = useDelete('services', record?.id, 'este serviço');

  const shops = useMemo(() => [...new Set(data.services.map((s) => s.shop).filter(Boolean))].slice(0, 6), [data.services]);
  const visible = showAll ? SERVICE_TYPES : SERVICE_TYPES.filter((t) => t.enabled || items.includes(t.key) || t.key === 'outro');
  const tips = items.map((k) => SERVICE_BY_KEY[k]?.tip).filter(Boolean);

  return (
    <SheetForm title={record ? 'Editar serviço' : 'Novo serviço'} canSave={items.length > 0 || title.trim().length > 0} onDelete={onDelete} onSave={async () => {
      const rec: Service = {
        vehicleId: data.vehicle.id!, date, km: parseNum(km), items: items.length ? items : ['outro'], title: title.trim() || undefined,
        cost: parseNum(cost), shop: shop.trim(), notes: notes.trim(), photos,
      };
      if (record?.id) await db.services.update(record.id, rec as never);
      else await db.services.add(rec);
      closeSheet();
      toast(record ? 'Serviço atualizado' : 'Serviço registrado');
    }}>
      <Field label="O que foi feito">
        <Chips value={items} onChange={setItems}
          options={visible.map((t) => ({ value: t.key, label: t.short, icon: <Icon name={t.icon} size={14} /> }))} />
        {!showAll && <button type="button" className="link-btn" style={{ fontSize: 14, alignSelf: 'flex-start' }} onClick={() => setShowAll(true)}>Mostrar todos os itens</button>}
      </Field>
      {tips.length > 0 && <div className="tipbox"><Info size={18} /><span>{tips[0]}</span></div>}
      <Field label="Descrição (opcional)"><Input value={title} onChange={setTitle} placeholder="Ex.: Revisão dos 100 mil" /></Field>
      <div className="field-row">
        <Field label="Data"><Input type="date" value={date} onChange={setDate} /></Field>
        <Field label="Km"><Input value={km} onChange={setKm} inputMode="numeric" suffix="km" /></Field>
      </div>
      <Field label="Valor total"><Input value={cost} onChange={setCost} inputMode="decimal" prefix="R$" placeholder="0,00" /></Field>
      <Field label="Oficina / onde" hint={shops.length ? (
        <span className="chips" style={{ marginTop: 4 }}>{shops.map((s) => <button type="button" key={s} className="chip" onClick={() => setShop(s)}>{s}</button>)}</span>
      ) : undefined}>
        <Input value={shop} onChange={setShop} placeholder="Ex.: Auto Center do Zé" />
      </Field>
      <Field label="Observações"><TextArea value={notes} onChange={setNotes} placeholder="Marca do óleo, peças, garantia..." /></Field>
      <Field label="Fotos (nota fiscal, peças)"><Photos value={photos} onChange={setPhotos} /></Field>
    </SheetForm>
  );
}

/* ---------------- Abastecimento ---------------- */

export function FuelForm({ record, prefill }: { record?: FuelLog; prefill?: { total: number; station: string; date: string; pendingAt: string } }) {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const last = [...data.fuel].sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km)[0];
  const flex = data.vehicle.fuel === 'flex';
  const [fuel, setFuel] = useState<FuelKind>(record?.fuel ?? last?.fuel ?? (data.vehicle.fuel === 'flex' ? 'etanol' : (data.vehicle.fuel as FuelKind)));
  const [date, setDate] = useState(record?.date ?? prefill?.date ?? today());
  const [km, setKm] = useState(record ? String(record.km) : '');
  const [price, setPrice] = useState(numStr(record?.pricePerL) || numStr(data.fuel.filter((f) => f.fuel === fuel).sort((a, b) => b.date.localeCompare(a.date))[0]?.pricePerL));
  const [liters, setLiters] = useState(numStr(record?.liters));
  const [total, setTotal] = useState(numStr(record?.total ?? prefill?.total));
  const [full, setFull] = useState(record?.full ?? true);
  const [station, setStation] = useState(record?.station ?? prefill?.station ?? last?.station ?? '');
  const onDelete = useDelete('fuel', record?.id, 'este abastecimento');

  const p = parseNum(price), l = parseNum(liters), t = parseNum(total);
  // Preenche o que falta: dois de três (preço, litros, total).
  const calc = p && l && !t ? { total: p * l } : p && t && !l ? { liters: t / p } : l && t && !p ? { price: t / l } : {};
  const finalL = l || calc.liters || 0;
  const finalT = t || calc.total || 0;
  const finalP = p || calc.price || (finalL ? finalT / finalL : 0);
  const cur = currentKm(data);

  return (
    <SheetForm title={record ? 'Editar abastecimento' : 'Abastecimento'} canSave={parseNum(km) > 0 && finalL > 0 && finalT > 0} onDelete={onDelete} onSave={async () => {
      const rec: FuelLog = { vehicleId: data.vehicle.id!, date, km: parseNum(km), liters: finalL, pricePerL: finalP, total: finalT, fuel, full, station: station.trim() };
      if (record?.id) await db.fuel.update(record.id, rec as never);
      else await db.fuel.add(rec);
      if (prefill) await dropPending(prefill.pendingAt);
      closeSheet();
      toast(record ? 'Abastecimento atualizado' : 'Abastecimento registrado');
    }}>
      {flex && (
        <Field label="Combustível">
          <Segmented value={fuel} onChange={(f) => {
            setFuel(f);
            const lp = data.fuel.filter((x) => x.fuel === f).sort((a, b) => b.date.localeCompare(a.date))[0]?.pricePerL;
            if (lp && !record) setPrice(numStr(lp));
          }} options={[{ value: 'etanol', label: 'Etanol' }, { value: 'gasolina', label: 'Gasolina' }]} />
        </Field>
      )}
      <div className="field-row">
        <Field label="Data"><Input type="date" value={date} onChange={setDate} /></Field>
        <Field label="Km no painel"><Input value={km} onChange={setKm} inputMode="numeric" placeholder={int(cur)} suffix="km" autoFocus={!record} /></Field>
      </div>
      <div className="field-row">
        <Field label="Preço / litro"><Input value={price} onChange={setPrice} inputMode="decimal" prefix="R$" placeholder="0,00" /></Field>
        <Field label="Litros"><Input value={liters} onChange={setLiters} inputMode="decimal" suffix="L" placeholder={calc.liters ? dec(calc.liters, 2) : '0'} /></Field>
      </div>
      <Field label="Total pago" hint="Preencha dois dos três campos e o app calcula o outro.">
        <Input value={total} onChange={setTotal} inputMode="decimal" prefix="R$" placeholder={calc.total ? dec(calc.total, 2) : '0,00'} />
      </Field>
      {finalL > 0 && finalT > 0 && (
        <div className="calc" style={{ marginBottom: 16 }}><span>{dec(finalL, 2)} L × {money(finalP)}</span><b>{money(finalT)}</b></div>
      )}
      <Toggle checked={full} onChange={setFull} label="Completei o tanque" sub="Necessário para calcular o consumo (km/L)" />
      <Field label="Posto (opcional)"><Input value={station} onChange={setStation} placeholder="Ex.: Shell da Av. Brasil" /></Field>
    </SheetForm>
  );
}

/* ---------------- Gasto avulso ---------------- */

export function ExpenseForm({ record, category: initialCat }: { record?: Expense; category?: string }) {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const [category, setCategory] = useState(record?.category ?? initialCat ?? 'estacionamento');
  const [description, setDescription] = useState(record?.description ?? '');
  const [amount, setAmount] = useState(numStr(record?.amount));
  const [date, setDate] = useState(record?.date ?? today());
  const onDelete = useDelete('expenses', record?.id, 'este gasto');
  return (
    <SheetForm title={record ? 'Editar gasto' : 'Novo gasto'} canSave={parseNum(amount) > 0} onDelete={onDelete} onSave={async () => {
      const cat = EXPENSE_CATEGORIES.find((c) => c.key === category);
      const rec: Expense = { vehicleId: data.vehicle.id!, date, category, description: description.trim() || cat?.label || 'Gasto', amount: parseNum(amount) };
      if (record?.id) await db.expenses.update(record.id, rec as never);
      else await db.expenses.add(rec);
      closeSheet();
      toast('Gasto salvo');
    }}>
      <Field label="Valor"><Input value={amount} onChange={setAmount} inputMode="decimal" prefix="R$" placeholder="0,00" autoFocus={!record} /></Field>
      <Field label="Categoria">
        <div className="chips">
          {EXPENSE_CATEGORIES.map((c) => (
            <button type="button" key={c.key} className={'chip' + (category === c.key ? ' on' : '')} onClick={() => setCategory(c.key)}>
              <Icon name={c.icon} size={14} />{c.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Descrição"><Input value={description} onChange={setDescription} placeholder="Ex.: Lavagem completa" /></Field>
      <Field label="Data"><Input type="date" value={date} onChange={setDate} /></Field>
    </SheetForm>
  );
}

/* ---------------- Documento / vencimento ---------------- */

export function DocForm({ record }: { record?: CarDoc }) {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const [type, setType] = useState(record?.type ?? 'ipva');
  const [title, setTitle] = useState(record?.title ?? '');
  const [dueDate, setDue] = useState(record?.dueDate ?? today());
  const [amount, setAmount] = useState(numStr(record?.amount));
  const [paid, setPaid] = useState(record?.paid ?? false);
  const [repeat, setRepeat] = useState(record?.repeatYearly ?? DOC_BY_KEY['ipva'].repeat);
  const [notes, setNotes] = useState(record?.notes ?? '');
  const [photos, setPhotos] = useState<string[]>(record?.photo ? [record.photo] : []);
  const onDelete = useDelete('docs', record?.id, 'este item');
  const year = dueDate.slice(0, 4);
  const autoTitle = `${DOC_BY_KEY[type]?.label ?? 'Documento'} ${type === 'cnh' ? '' : year}`.trim();

  return (
    <SheetForm title={record ? 'Editar vencimento' : 'Novo vencimento'} onDelete={onDelete} onSave={async () => {
      const rec: CarDoc = {
        vehicleId: data.vehicle.id!, type, title: title.trim() || autoTitle, dueDate, amount: parseNum(amount), paid,
        paidAt: paid ? record?.paidAt ?? today() : undefined, repeatYearly: repeat, notes: notes.trim(), photo: photos[0],
      };
      if (record?.id) await db.docs.update(record.id, rec as never);
      else await db.docs.add(rec);
      if (paid && !record?.paid && repeat) await createNextYear(rec);
      closeSheet();
      toast('Salvo');
    }}>
      <Field label="Tipo">
        <div className="chips">
          {DOC_TYPES.map((d) => (
            <button type="button" key={d.key} className={'chip' + (type === d.key ? ' on' : '')} onClick={() => { setType(d.key); setRepeat(d.repeat); }}>
              <Icon name={d.icon} size={14} />{d.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Nome"><Input value={title} onChange={setTitle} placeholder={autoTitle} /></Field>
      <div className="field-row">
        <Field label="Vencimento"><Input type="date" value={dueDate} onChange={setDue} /></Field>
        <Field label="Valor"><Input value={amount} onChange={setAmount} inputMode="decimal" prefix="R$" placeholder="0,00" /></Field>
      </div>
      <Toggle checked={paid} onChange={setPaid} label="Já está pago" sub="Entra nos gastos do mês do pagamento" />
      <Toggle checked={repeat} onChange={setRepeat} label="Repetir todo ano" sub="Ao marcar como pago, cria o do ano seguinte" />
      <Field label="Observações"><TextArea value={notes} onChange={setNotes} placeholder="Parcelas, apólice, corretor..." /></Field>
      <Field label="Foto do documento"><Photos value={photos} onChange={setPhotos} max={1} /></Field>
    </SheetForm>
  );
}

export async function createNextYear(doc: CarDoc) {
  const next = addMonths(doc.dueDate, 12);
  const exists = await db.docs.where('vehicleId').equals(doc.vehicleId).filter((d) => d.type === doc.type && d.dueDate === next).count();
  if (exists) return;
  const oldYear = doc.dueDate.slice(0, 4), newYear = next.slice(0, 4);
  await db.docs.add({
    vehicleId: doc.vehicleId, type: doc.type, title: doc.title.replace(oldYear, newYear), dueDate: next, amount: doc.amount,
    paid: false, repeatYearly: true, notes: '',
  });
}

/* ---------------- Lembrete ---------------- */

export function ReminderForm({ record }: { record?: Reminder }) {
  const data = useData();
  const { closeSheet, toast } = useApp();
  const [title, setTitle] = useState(record?.title ?? '');
  const [mode, setMode] = useState<'date' | 'km' | 'both'>(record ? (record.dueDate && record.dueKm ? 'both' : record.dueKm ? 'km' : 'date') : 'date');
  const [dueDate, setDue] = useState(record?.dueDate ?? addMonths(today(), 1));
  const [dueKm, setDueKm] = useState(record?.dueKm ? String(record.dueKm) : String(currentKm(data) + 1000));
  const [notes, setNotes] = useState(record?.notes ?? '');
  const [done, setDone] = useState(record?.done ?? false);
  const onDelete = useDelete('reminders', record?.id, 'este lembrete');
  return (
    <SheetForm title={record ? 'Editar lembrete' : 'Novo lembrete'} canSave={title.trim().length > 0} onDelete={onDelete} onSave={async () => {
      const rec: Reminder = {
        vehicleId: data.vehicle.id!, title: title.trim(), notes: notes.trim(), done,
        dueDate: mode !== 'km' ? dueDate : undefined, dueKm: mode !== 'date' ? parseNum(dueKm) : undefined,
      };
      if (record?.id) await db.reminders.update(record.id, rec as never);
      else await db.reminders.add(rec);
      closeSheet();
      toast('Lembrete salvo');
    }}>
      <Field label="Lembrar de"><Input value={title} onChange={setTitle} placeholder="Ex.: Calibrar pneus, trocar palheta" autoFocus={!record} /></Field>
      <Field label="Quando">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'date', label: 'Data' }, { value: 'km', label: 'Km' }, { value: 'both', label: 'O que vier antes' }]} />
      </Field>
      {mode !== 'km' && <Field label="Data"><Input type="date" value={dueDate} onChange={setDue} /></Field>}
      {mode !== 'date' && <Field label="Com" hint={`Agora: ${fmtKm(currentKm(data))}`}><Input value={dueKm} onChange={setDueKm} inputMode="numeric" suffix="km" /></Field>}
      <Field label="Observações"><TextArea value={notes} onChange={setNotes} /></Field>
      {record && <Toggle checked={done} onChange={setDone} label="Concluído" />}
    </SheetForm>
  );
}

/* ---------------- Plano (intervalo de um item) ---------------- */

export function PlanForm({ plan }: { plan: Plan }) {
  const { closeSheet, toast } = useApp();
  const type = SERVICE_BY_KEY[plan.typeKey];
  const [everyKm, setEveryKm] = useState(plan.everyKm ? String(plan.everyKm) : '');
  const [everyMonths, setEveryMonths] = useState(plan.everyMonths ? String(plan.everyMonths) : '');
  const [enabled, setEnabled] = useState(plan.enabled);
  return (
    <SheetForm title={type?.short ?? 'Intervalo'} onSave={async () => {
      await db.plans.update(plan.id!, { everyKm: parseNum(everyKm), everyMonths: parseNum(everyMonths), enabled });
      closeSheet();
      toast('Intervalo atualizado');
    }}>
      <p className="muted" style={{ marginBottom: 16 }}>{type?.label}. Avisa no que vencer primeiro: quilometragem ou tempo. Deixe em branco para ignorar.</p>
      <div className="field-row">
        <Field label="A cada"><Input value={everyKm} onChange={setEveryKm} inputMode="numeric" suffix="km" placeholder="—" /></Field>
        <Field label="Ou a cada"><Input value={everyMonths} onChange={setEveryMonths} inputMode="numeric" suffix="meses" placeholder="—" /></Field>
      </div>
      {type?.tip && <div className="tipbox"><Info size={18} /><span>{type.tip}</span></div>}
      <Toggle checked={enabled} onChange={setEnabled} label="Acompanhar este item" sub="Desligue se não se aplica ao seu carro" />
      <p className="note">Sugestão inicial: {type?.everyKm ? `${int(type.everyKm)} km` : '—'}{type?.everyMonths ? ` ou ${type.everyMonths} meses` : ''}. Confira o manual do proprietário.</p>
    </SheetForm>
  );
}

/* ---------------- Veículo ---------------- */

export function VehicleForm({ record, onSaved }: { record?: Vehicle; onSaved?: (id: number) => void }) {
  const { closeSheet, toast } = useApp();
  const [v, setV] = useState<Vehicle>(record ?? {
    nickname: '', make: 'Chevrolet', model: 'Astra', version: '2.0 Flex', year: 2009, plate: '', color: '', fuel: 'flex', tankL: 52, initialKm: 0,
    createdAt: new Date().toISOString(),
  });
  const set = <K extends keyof Vehicle>(k: K, val: Vehicle[K]) => setV((o) => ({ ...o, [k]: val }));
  return (
    <SheetForm title={record ? 'Editar carro' : 'Novo carro'} canSave={v.model.trim().length > 0} onSave={async () => {
      const rec = { ...v, nickname: v.nickname.trim(), plate: v.plate.toUpperCase().replace(/[^A-Z0-9]/g, '') };
      let id = record?.id;
      if (id) await db.vehicles.update(id, rec as never);
      else id = await createVehicle(rec);
      closeSheet();
      toast('Carro salvo');
      onSaved?.(id!);
    }}>
      <Field label="Foto do carro (opcional)">
        <Photos value={v.photo ? [v.photo] : []} onChange={(p) => set('photo', p[0])} max={1} label="Escolher foto" />
      </Field>
      <div className="field-row">
        <Field label="Marca"><Input value={v.make} onChange={(x) => set('make', x)} /></Field>
        <Field label="Modelo"><Input value={v.model} onChange={(x) => set('model', x)} /></Field>
      </div>
      <div className="field-row">
        <Field label="Versão / motor"><Input value={v.version} onChange={(x) => set('version', x)} /></Field>
        <Field label="Ano"><Input value={v.year || ''} onChange={(x) => set('year', parseNum(x))} inputMode="numeric" /></Field>
      </div>
      <div className="field-row">
        <Field label="Placa"><Input value={v.plate} onChange={(x) => set('plate', x.toUpperCase())} placeholder="ABC1D23" maxLength={8} /></Field>
        <Field label="Apelido"><Input value={v.nickname} onChange={(x) => set('nickname', x)} placeholder="Ex.: Astrinha" /></Field>
      </div>
      <Field label="Combustível">
        <Segmented value={v.fuel} onChange={(x) => set('fuel', x)} options={[
          { value: 'flex', label: 'Flex' }, { value: 'gasolina', label: 'Gasolina' }, { value: 'etanol', label: 'Etanol' }, { value: 'diesel', label: 'Diesel' }]} />
      </Field>
      <div className="field-row">
        <Field label="Tanque"><Input value={v.tankL || ''} onChange={(x) => set('tankL', parseNum(x))} inputMode="numeric" suffix="L" /></Field>
        <Field label={record ? 'Km inicial' : 'Km atual'}><Input value={v.initialKm || ''} onChange={(x) => set('initialKm', parseNum(x))} inputMode="numeric" suffix="km" /></Field>
      </div>
      <Field label="Cor"><Input value={v.color} onChange={(x) => set('color', x)} placeholder="Ex.: Prata" /></Field>
    </SheetForm>
  );
}

export async function createVehicle(v: Vehicle): Promise<number> {
  const id = (await db.vehicles.add(v)) as number;
  await db.plans.bulkAdd(SERVICE_TYPES.filter((t) => t.key !== 'outro').map((t) => ({
    vehicleId: id, typeKey: t.key, everyKm: t.everyKm, everyMonths: t.everyMonths, enabled: t.enabled,
  })));
  return id;
}
