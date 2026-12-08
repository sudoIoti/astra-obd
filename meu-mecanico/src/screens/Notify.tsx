import { useEffect, useState } from 'react';
import { Bell, BellRing, Send, Copy, Fuel, Smartphone, CircleCheck, TriangleAlert } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp, useData } from '../state';
import { Page, Section, Card, Button, List, Row, Toggle } from '../ui/kit';
import { getSetting, setSetting } from '../db';
import { buildNotifications } from '../logic';
import { dateShort, relative } from '../format';
import { enablePush, disablePush, testPush, pushSupport, syncSchedule, shortcutURL, isIOS } from '../push';

export function Notify() {
  const data = useData();
  const { toast } = useApp();
  const enabled = useLiveQuery(() => getSetting('pushEnabled', false), []);
  const weeklyKm = useLiveQuery(() => getSetting('weeklyKm', true), []) ?? true;
  const syncedAt = useLiveQuery(() => getSetting<string | null>('pushSyncedAt', null), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sup = pushSupport();
  const upcoming = buildNotifications(data).slice(0, 6);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError('');
    try { await fn(); toast(ok); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Page title="Notificações" back subtitle="Avisos de manutenção, vencimentos e km">
      <Section>
        <Card>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span className="row__icon" style={{ '--c': enabled ? 'var(--ok)' : '#f5c542' } as React.CSSProperties}>{enabled ? <BellRing size={19} /> : <Bell size={19} />}</span>
            <div style={{ flex: 1 }}>
              <strong>{enabled ? 'Notificações ligadas' : 'Receba avisos no celular'}</strong>
              <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
                {enabled
                  ? `O app avisa 7 dias antes de cada troca prevista, de documentos vencendo e dos lembretes. Agenda enviada ${syncedAt ? relative(syncedAt.slice(0, 10)) : '—'}.`
                  : 'Avisos de manutenção chegando (por km ou data), IPVA/seguro vencendo e um pedido semanal do km. Chegam às 8h, mesmo com o app fechado.'}
              </p>
            </div>
          </div>
          {!sup.ok && <div className="tipbox mt12" style={{ marginBottom: 0 }}><Smartphone size={18} /><span>{sup.reason}</span></div>}
          {error && <p style={{ color: 'var(--bad)', fontSize: 14, marginTop: 12 }}><TriangleAlert size={14} style={{ verticalAlign: -2 }} /> {error}</p>}
          <div className="btn-row mt16">
            {enabled ? (
              <>
                <Button variant="secondary" small icon={<Send size={15} />} disabled={busy} onClick={() => run(testPush, 'Enviado! Deve chegar em segundos')}>Testar</Button>
                <Button variant="secondary" small disabled={busy} onClick={() => run(disablePush, 'Notificações desligadas')}>Desligar</Button>
              </>
            ) : (
              <Button icon={<Bell size={17} />} disabled={busy || !sup.ok} onClick={() => run(() => enablePush(weeklyKm), 'Notificações ligadas')}>Ativar notificações</Button>
            )}
          </div>
        </Card>
      </Section>

      <Section>
        <Toggle checked={weeklyKm} label="Pedir o km toda semana" sub="Domingo de manhã, para manter as previsões certas"
          onChange={async (v) => { await setSetting('weeklyKm', v); if (enabled) await syncSchedule(true).catch(() => {}); }} />
      </Section>

      {upcoming.length > 0 && (
        <Section title="Próximos avisos">
          <List>
            {upcoming.map((n) => <Row key={n.tag + n.at} icon={<Bell size={17} />} iconColor="#f5c542" title={n.title.replace(/^\S+\s/, '')} subtitle={`${dateShort(n.at)} · ${n.body}`} />)}
          </List>
        </Section>
      )}

      <ShortcutSetup />
      <div className="spacer" />
    </Page>
  );
}

function ShortcutSetup() {
  const { toast } = useApp();
  const [filter, setFilter] = useState(false);
  const [url, setUrl] = useState('');
  useEffect(() => { getSetting('shortcutFilter', false).then(setFilter); }, []);
  return (
    <Section title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Fuel size={18} />Abastecimento automático</span>}>
      <Card>
        <p className="muted" style={{ fontSize: 14.5 }}>
          Pagando o posto com <b>Apple Pay</b>, um Atalho do iPhone manda o valor e o nome do posto para cá. Você recebe uma notificação e só completa os litros e o km.
        </p>
        <ol className="steps">
          <li>Toque em <b>Copiar endereço</b> abaixo.</li>
          <li>Abra o app <b>Atalhos</b> → aba <b>Automação</b> → <b>+</b> → <b>Transação</b> (no iOS 26: <b>Carteira</b>).</li>
          <li>Escolha os cartões que usa no posto. Em <b>Categoria</b>, deixe só a de combustível/posto, se existir. Marque <b>Executar Imediatamente</b> e desligue <b>Notificar ao Executar</b>.</li>
          <li>Toque em <b>Nova Automação em Branco</b> e adicione a ação <b>Obter Conteúdo do URL</b>.</li>
          <li>No URL, cole o endereço. Em <b>Mostrar Mais</b>: Método <b>POST</b>, Corpo <b>JSON</b>, e adicione dois campos de texto: <b>valor</b> = Entrada do Atalho → <i>Quantia</i> e <b>posto</b> = Entrada do Atalho → <i>Comerciante</i>.</li>
          <li>Toque em <b>OK</b>. Pronto: no próximo abastecimento com Apple Pay, chega o aviso.</li>
        </ol>
        <Toggle checked={filter} onChange={async (v) => { setFilter(v); setUrl(''); await setSetting('shortcutFilter', v); }}
          label="Ignorar o que não for posto" sub="Use se não encontrar a categoria: filtra pelo nome (posto, Shell, Ipiranga, BR…)" />
        <Button block icon={<Copy size={17} />} onClick={async () => {
          const u = await shortcutURL(filter);
          setUrl(u);
          try { await navigator.clipboard.writeText(u); toast('Endereço copiado'); } catch { toast('Toque e segure no endereço para copiar'); }
        }}>Copiar endereço do Atalho</Button>
        {url && <div className="codebox mt12">{url}</div>}
        <p className="note">
          <CircleCheck size={12} style={{ verticalAlign: -1 }} /> O endereço é só deste aparelho; não compartilhe. {isIOS() ? '' : 'Esse recurso é do iPhone.'} Pagamento com cartão físico ou Pix não dispara o Atalho.
        </p>
      </Card>
    </Section>
  );
}
