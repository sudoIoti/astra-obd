import { useEffect, useState, type ReactNode } from 'react';
import { House, Wrench, Fuel, ChartColumn, Ellipsis, CircleCheck } from 'lucide-react';
import { AppProvider, useApp, firstVehicleId, type Tab } from './state';
import { Home } from './screens/Home';
import { Maintenance } from './screens/Maintenance';
import { FuelScreen } from './screens/Fuel';
import { Expenses } from './screens/Expenses';
import { More, Docs, Reminders, VehicleScreen, Vehicles, Backup, About } from './screens/More';
import { ObdScreen } from './screens/Obd';
import { Notify } from './screens/Notify';
import { OdometerForm } from './forms/forms';
import { pullInbox, syncSchedule } from './push';
import { Welcome } from './screens/Welcome';
import { Button, cx } from './ui/kit';
import { alerts } from './logic';
import { setSetting } from './db';

export default function App() {
  const [boot, setBoot] = useState<{ vid: number | null } | null>(null);
  useEffect(() => { firstVehicleId().then((vid) => setBoot({ vid })); }, []);
  if (!boot) return null;
  if (!boot.vid) return <Welcome onDone={(id) => { setSetting('activeVehicle', id); setBoot({ vid: id }); }} />;
  return (
    <AppProvider initialVehicle={boot.vid}>
      <Shell />
    </AppProvider>
  );
}

const SCREENS: Record<string, () => ReactNode> = {
  docs: () => <Docs />, reminders: () => <Reminders />, vehicle: () => <VehicleScreen />, vehicles: () => <Vehicles />,
  backup: () => <Backup />, about: () => <About />, obd: () => <ObdScreen />, notify: () => <Notify />,
};

const TABS: { key: Tab; label: string; icon: ReactNode }[] = [
  { key: 'home', label: 'Início', icon: <House size={23} /> },
  { key: 'maint', label: 'Manutenção', icon: <Wrench size={23} /> },
  { key: 'fuel', label: 'Combustível', icon: <Fuel size={23} /> },
  { key: 'money', label: 'Gastos', icon: <ChartColumn size={23} /> },
  { key: 'more', label: 'Mais', icon: <Ellipsis size={23} /> },
];

function Shell() {
  const { data, tab, setTab, stack, sheet, closeSheet, toastText, confirmState, push, openSheet, toast } = useApp();

  // Atalho: endereço terminando em #obd abre direto o diagnóstico (útil no Bluefy).
  useEffect(() => {
    if (location.hash === '#obd') { history.replaceState(null, '', location.pathname); push('obd'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Abrir a partir de uma notificação (?km=1 / ?inbox=1) e buscar abastecimentos do Atalho.
  useEffect(() => {
    const handle = (href: string) => {
      const u = new URL(href, location.origin);
      if (u.searchParams.has('km')) openSheet(() => <OdometerForm />);
      if (u.search) history.replaceState(history.state, '', u.pathname);
    };
    const refresh = () => pullInbox().then((n) => { if (n) { setTab('home'); toast(n > 1 ? `${n} abastecimentos para completar` : 'Abastecimento recebido do Atalho'); } }).catch(() => {});
    handle(location.href);
    refresh();
    const onVis = () => { if (document.visibilityState === 'visible') refresh(); };
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'open-url') { handle(e.data.url); refresh(); } };
    document.addEventListener('visibilitychange', onVis);
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => { document.removeEventListener('visibilitychange', onVis); navigator.serviceWorker?.removeEventListener('message', onMsg); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mantém a agenda de notificações do servidor em dia quando os dados mudam.
  useEffect(() => {
    if (!data) return;
    const t = setTimeout(() => { syncSchedule().catch(() => {}); }, 3000);
    return () => clearTimeout(t);
  }, [data]);

  // Selo no ícone do app com o número de pendências (quando o sistema permite).
  useEffect(() => {
    if (!data) return;
    const n = alerts(data).filter((a) => a.status === 'overdue').length;
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    (n ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => {});
  }, [data]);

  if (!data) return null;
  const top = stack[stack.length - 1];

  return (
    <div className="app">
      {top ? (
        <div key={top.key} className="page--pushed">{SCREENS[top.name]?.()}</div>
      ) : (
        <div key={tab}>
          {tab === 'home' && <Home />}
          {tab === 'maint' && <Maintenance />}
          {tab === 'fuel' && <FuelScreen />}
          {tab === 'money' && <Expenses />}
          {tab === 'more' && <More />}
        </div>
      )}

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.key} className={cx('tabbar__btn', tab === t.key && !top && 'on')} onClick={() => setTab(t.key)}>
            {t.icon}<span>{t.label}</span>
          </button>
        ))}
      </nav>

      {sheet && (
        <>
          <div className="sheet-backdrop" onClick={closeSheet} />
          <div className="sheet" role="dialog">
            <div className="sheet__grab" />
            {sheet(closeSheet)}
          </div>
        </>
      )}

      {toastText && <div className="toast"><CircleCheck size={18} color="var(--ok)" />{toastText}</div>}

      {confirmState && (
        <div className="dialog-wrap" onClick={() => confirmState.resolve(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>{confirmState.title}</h3>
            {confirmState.message && <p>{confirmState.message}</p>}
            <div className="btn-row">
              <Button variant="secondary" small onClick={() => confirmState.resolve(false)}>Cancelar</Button>
              <Button variant={confirmState.danger ? 'danger' : 'primary'} small onClick={() => confirmState.resolve(true)}>{confirmState.ok ?? 'OK'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
