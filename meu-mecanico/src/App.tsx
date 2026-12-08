import { useEffect, useState, type ReactNode } from 'react';
import { House, Wrench, Fuel, ChartColumn, Ellipsis, CircleCheck } from 'lucide-react';
import { AppProvider, useApp, firstVehicleId, type Tab } from './state';
import { Home } from './screens/Home';
import { Maintenance } from './screens/Maintenance';
import { FuelScreen } from './screens/Fuel';
import { Expenses } from './screens/Expenses';
import { More, Docs, Reminders, VehicleScreen, Vehicles, Backup, About } from './screens/More';
import { ObdScreen } from './screens/Obd';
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
  backup: () => <Backup />, about: () => <About />, obd: () => <ObdScreen />,
};

const TABS: { key: Tab; label: string; icon: ReactNode }[] = [
  { key: 'home', label: 'Início', icon: <House size={23} /> },
  { key: 'maint', label: 'Manutenção', icon: <Wrench size={23} /> },
  { key: 'fuel', label: 'Combustível', icon: <Fuel size={23} /> },
  { key: 'money', label: 'Gastos', icon: <ChartColumn size={23} /> },
  { key: 'more', label: 'Mais', icon: <Ellipsis size={23} /> },
];

function Shell() {
  const { data, tab, setTab, stack, sheet, closeSheet, toastText, confirmState, push } = useApp();

  // Atalho: endereço terminando em #obd abre direto o diagnóstico (útil no Bluefy).
  useEffect(() => {
    if (location.hash === '#obd') { history.replaceState(null, '', location.pathname); push('obd'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
