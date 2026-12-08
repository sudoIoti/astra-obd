import { useCallback, useEffect, useRef, useState } from 'react';
import { ELM327, PIDS } from './obd-core.js';
import { BLETransport } from './ble.js';
import { DemoTransport } from './demo.js';

export type ObdState = 'idle' | 'connecting' | 'connected' | 'error';
export interface Dtcs { stored: string[]; pending: string[] }

export const LIVE_PIDS = [0x0c, 0x05, 0x0d, 0x04, 0x11, 0x0b, 0x0f, 0x06, 0x07, 0x0e, 0x14];
export const PID_INFO: Record<number, { name: string; unit: string; max: number }> = PIDS;

export const hasBluetooth = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator;

interface Elm {
  init(): Promise<{ protocol: string; protocolName: string; supported: Set<number> }>;
  readPid(pid: number): Promise<number | null>;
  batteryVoltage(): Promise<number | null>;
  readDTCs(): Promise<Dtcs>;
  clearDTCs(): Promise<boolean>;
  supported: Set<number>;
}

export function useObd() {
  const [state, setState] = useState<ObdState>('idle');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [adapter, setAdapter] = useState('');
  const [protocol, setProtocol] = useState('');
  const [values, setValues] = useState<Record<string, number>>({});
  const [supported, setSupported] = useState<number[]>([]);
  const [demo, setDemo] = useState(false);
  const elm = useRef<Elm | null>(null);
  const transport = useRef<{ disconnect(): void; name: string; connect(): Promise<void>; onDisconnect: () => void } | null>(null);
  const live = useRef(false);
  const busy = useRef(false);
  const startedAt = useRef(0);

  const stopLive = () => { live.current = false; };

  const disconnect = useCallback(() => {
    stopLive();
    transport.current?.disconnect();
    transport.current = null;
    elm.current = null;
    setState('idle');
    setValues({});
  }, []);

  useEffect(() => () => { stopLive(); transport.current?.disconnect(); }, []);

  const connect = useCallback(async (useDemo = false) => {
    setError('');
    setState('connecting');
    setDemo(useDemo);
    try {
      const t = useDemo ? new DemoTransport() : new BLETransport();
      t.onDisconnect = () => { stopLive(); setState('idle'); setStatus('Adaptador desconectado'); };
      setStatus(useDemo ? 'Iniciando demonstração…' : 'Escolha o adaptador na lista…');
      await t.connect();
      transport.current = t;
      setAdapter(t.name);
      setStatus('Conversando com a ECU (pode levar até 20 s)…');
      const e: Elm = new ELM327(t);
      const info = await e.init();
      elm.current = e;
      setProtocol(info.protocolName);
      setSupported([...info.supported]);
      setState('connected');
      setStatus('');
      startedAt.current = Date.now();
      startLive();
    } catch (err) {
      const msg = (err as Error)?.message || String(err);
      transport.current?.disconnect();
      transport.current = null;
      if (/cancel|chosen|User cancelled/i.test(msg)) { setState('idle'); setStatus(''); return; }
      setError(msg);
      setState('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startLive = useCallback(async () => {
    if (live.current) return;
    live.current = true;
    let cycle = 0;
    while (live.current && elm.current) {
      if (busy.current) { await sleep(200); continue; }
      const e = elm.current;
      const pids = LIVE_PIDS.filter((p) => e.supported.has(p));
      // Prioriza RPM/temperatura/velocidade, e lê os demais em rodízio.
      const batch = [0x0c, 0x05, 0x0d].filter((p) => pids.includes(p));
      const rest = pids.filter((p) => !batch.includes(p));
      if (rest.length) batch.push(rest[cycle % rest.length], rest[(cycle + 1) % rest.length]);
      const out: Record<string, number> = {};
      for (const p of new Set(batch)) {
        if (!live.current || busy.current) break;
        try {
          const v = await e.readPid(p);
          if (v != null) out[p] = v;
        } catch { /* ignora uma leitura perdida */ }
      }
      if (cycle % 5 === 0 && !busy.current) {
        try { const b = await e.batteryVoltage(); if (b != null) out.battery = b; } catch { /* */ }
      }
      out._runtimeMin = (Date.now() - startedAt.current) / 60000;
      setValues((v) => ({ ...v, ...out }));
      cycle++;
      await sleep(demo ? 250 : 50);
    }
  }, [demo]);

  /** Pausa o painel ao vivo durante comandos de diagnóstico. */
  const exclusive = useCallback(async <T,>(fn: (e: Elm) => Promise<T>): Promise<T> => {
    if (!elm.current) throw new Error('Não conectado');
    busy.current = true;
    await sleep(350);
    try { return await fn(elm.current); } finally { busy.current = false; }
  }, []);

  const readDTCs = useCallback(() => exclusive((e) => e.readDTCs()), [exclusive]);
  const clearDTCs = useCallback(() => exclusive((e) => e.clearDTCs()), [exclusive]);

  return { state, error, status, adapter, protocol, values, supported, demo, connect, disconnect, readDTCs, clearDTCs };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
