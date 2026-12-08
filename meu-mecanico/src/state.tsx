import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, loadVehicleData, setSetting, type VehicleData } from './db';

export type Tab = 'home' | 'maint' | 'fuel' | 'money' | 'more';
export interface Screen { name: string; params?: Record<string, unknown>; key: number }

interface ConfirmOpts { title: string; message?: string; ok?: string; danger?: boolean }

interface Ctx {
  vehicleId: number | null;
  setVehicleId: (id: number) => void;
  data: VehicleData | null | undefined;
  tab: Tab;
  setTab: (t: Tab) => void;
  stack: Screen[];
  push: (name: string, params?: Record<string, unknown>) => void;
  pop: () => void;
  openSheet: (render: (close: () => void) => ReactNode) => void;
  closeSheet: () => void;
  sheet: ((close: () => void) => ReactNode) | null;
  toast: (text: string) => void;
  toastText: string | null;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
  confirmState: (ConfirmOpts & { resolve: (v: boolean) => void }) | null;
}

const AppCtx = createContext<Ctx>(null as never);
export const useApp = () => useContext(AppCtx);
/** Dados do veículo ativo (garantidos dentro das telas principais). */
export const useData = () => useContext(AppCtx).data as VehicleData;

let keySeq = 1;

export function AppProvider({ initialVehicle, children }: { initialVehicle: number | null; children: ReactNode }) {
  const [vehicleId, setVid] = useState<number | null>(initialVehicle);
  const [tab, setTabState] = useState<Tab>('home');
  const [stack, setStack] = useState<Screen[]>([]);
  const [sheet, setSheet] = useState<Ctx['sheet']>(null);
  const [toastText, setToast] = useState<string | null>(null);
  const [confirmState, setConfirm] = useState<Ctx['confirmState']>(null);
  const toastTimer = useRef<number>(0);
  const sheetRef = useRef<Ctx['sheet']>(null);
  sheetRef.current = sheet;

  const data = useLiveQuery(() => (vehicleId ? loadVehicleData(vehicleId) : Promise.resolve(null)), [vehicleId]);

  const setVehicleId = useCallback((id: number) => {
    setVid(id);
    setSetting('activeVehicle', id);
  }, []);

  // Botão voltar do Android / gesto: cada tela empilhada e cada folha ganham uma entrada no histórico.
  const depth = stack.length + (sheet ? 1 : 0);
  const depthRef = useRef(0);
  useEffect(() => {
    if (depth > depthRef.current) history.pushState({ d: depth }, '');
    depthRef.current = depth;
  }, [depth]);
  useEffect(() => {
    const onPop = () => {
      depthRef.current = Math.max(0, depthRef.current - 1);
      if (sheetRef.current) { sheetRef.current = null; setSheet(null); }
      else setStack((st) => st.slice(0, -1));
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const back = () => { if (depthRef.current > 0) history.back(); };

  const value = useMemo<Ctx>(() => ({
    vehicleId, setVehicleId, data, tab,
    setTab: (t) => {
      const n = stack.length + (sheet ? 1 : 0);
      setStack([]);
      setSheet(null);
      if (n) { depthRef.current = 0; history.go(-n); }
      setTabState(t);
      window.scrollTo({ top: 0 });
    },
    stack,
    push: (name, params) => setStack((s) => [...s, { name, params, key: keySeq++ }]),
    pop: back,
    openSheet: (render) => setSheet(() => render),
    closeSheet: back,
    sheet,
    toast: (text) => {
      clearTimeout(toastTimer.current);
      setToast(text);
      toastTimer.current = window.setTimeout(() => setToast(null), 2400);
    },
    toastText,
    confirm: (o) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve: (v) => { setConfirm(null); resolve(v); } })),
    confirmState,
  }), [vehicleId, setVehicleId, data, tab, stack, sheet, toastText, confirmState]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export async function firstVehicleId(): Promise<number | null> {
  const saved = (await db.settings.get('activeVehicle'))?.value as number | undefined;
  if (saved && (await db.vehicles.get(saved))) return saved;
  const v = await db.vehicles.toCollection().first();
  return v?.id ?? null;
}
