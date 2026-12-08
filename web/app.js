import { ELM327, PIDS, hex } from './obd-core.js';
import { BLETransport } from './ble.js';
import { DemoTransport } from './demo.js';
import { describeDTC } from './dtc-pt.js';
import { analyze, CAUSES } from './insights.js';

const $ = (s) => document.querySelector(s);
const state = { elm: null, transport: null, polling: false, values: {}, dtcs: null, startedAt: 0, wakeLock: null };

// ---------- Log ----------
const logLines = [];
function log(text) {
  logLines.push(text);
  if (logLines.length > 300) logLines.splice(0, logLines.length - 300);
  const el = $('#log');
  el.textContent = logLines.join('\n');
  el.scrollTop = el.scrollHeight;
}

function setStatus(text, cls) {
  const s = $('#status');
  s.textContent = text;
  s.className = 'status ' + cls;
}

// ---------- Conexão ----------
async function connect(kind) {
  $('#connectMsg').textContent = '';
  $('#btnConnect').disabled = $('#btnDemo').disabled = true;
  setStatus('Conectando…', 'busy');
  const t = kind === 'demo' ? new DemoTransport() : new BLETransport();
  try {
    await t.connect();
    t.onDisconnect = () => disconnected('Adaptador desconectou.');
    setStatus('Falando com a ECU…', 'busy');
    $('#connectMsg').textContent = 'Inicializando o ELM327 e procurando o protocolo do carro (pode levar até 20 s)…';
    const elm = new ELM327(t, log);
    const info = await elm.init();
    state.elm = elm; state.transport = t; state.values = {}; state.startedAt = Date.now();
    $('#proto').textContent = `${t.name} · ${info.protocolName} · ${info.supported.size} sensores`;
    setStatus('Conectado', 'on');
    $('#connect').hidden = true;
    $('#tabs').hidden = $('#footer').hidden = false;
    showTab('dash');
    buildTiles();
    keepAwake();
    startPolling();
  } catch (e) {
    t.disconnect();
    setStatus('Desconectado', 'off');
    if (e?.name !== 'NotFoundError') $('#connectMsg').textContent = e.message || String(e);
  } finally {
    $('#btnConnect').disabled = $('#btnDemo').disabled = false;
  }
}

function disconnected(msg) {
  state.polling = false;
  state.elm = null;
  state.transport?.disconnect();
  state.transport = null;
  state.wakeLock?.release?.().catch(() => {});
  setStatus('Desconectado', 'off');
  $('#connect').hidden = false;
  $('#tabs').hidden = $('#footer').hidden = true;
  document.querySelectorAll('main section').forEach((s) => (s.hidden = true));
  $('#connectMsg').textContent = msg || '';
}

async function keepAwake() {
  try { state.wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
}

// ---------- Painel ----------
const FAST = [0x0c, 0x0d];
const SLOW = [0x05, 0x04, 0x11, 0x0b, 0x0f, 0x0e, 0x06, 0x07, 0x14, 0x10, 0x42];

function supported(pid) {
  return !state.elm || state.elm.supported.size === 0 || state.elm.supported.has(pid);
}

function buildTiles() {
  const tiles = $('#tiles');
  tiles.innerHTML = '';
  const add = (id, label) => {
    const d = document.createElement('div');
    d.className = 'tile'; d.id = 'tile-' + id;
    d.innerHTML = `<div class="lbl">${label}</div><div class="val">–</div>`;
    tiles.appendChild(d);
  };
  add('battery', 'Bateria (no conector)');
  SLOW.filter(supported).forEach((p) => add(hex(p), PIDS[p].name));
}

function fmt(pid, v) {
  if (v == null) return '–';
  const d = PIDS[pid]?.unit === 'V' ? 2 : PIDS[pid]?.unit === '%' ? 1 : 0;
  return v.toFixed(d);
}

function tileLevel(pid, v) {
  if (pid === 0x05) return v >= 110 ? 'danger' : v >= 104 ? 'warn' : '';
  if (pid === 0x06 || pid === 0x07) return Math.abs(v) > 20 ? 'danger' : Math.abs(v) > 10 ? 'warn' : '';
  if (pid === 'battery') return v < 12.0 || v > 15 ? 'danger' : v < 12.4 ? 'warn' : '';
  return '';
}

function updateTile(pid, v) {
  const el = $('#tile-' + (pid === 'battery' ? 'battery' : hex(pid)));
  if (!el) return;
  const unit = pid === 'battery' ? 'V' : PIDS[pid].unit;
  el.querySelector('.val').innerHTML = `${pid === 'battery' ? (v?.toFixed(1) ?? '–') : fmt(pid, v)} <small>${unit}</small>`;
  el.className = 'tile ' + (v == null ? '' : tileLevel(pid, v));
}

function gauge(el, value, max, label, unit) {
  const frac = Math.max(0, Math.min(1, (value ?? 0) / max));
  const r = 40, c = Math.PI * r;
  el.innerHTML = `<svg viewBox="0 0 100 58">
    <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="#2a2f3a" stroke-width="8" stroke-linecap="round"/>
    <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="${frac > 0.85 ? '#e5484d' : '#3d8bfd'}" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${c * frac} ${c}"/></svg>
    <div class="val">${value == null ? '–' : Math.round(value)}</div><div class="lbl">${label} (${unit})</div>`;
}

function renderGauges() {
  gauge($('#g-rpm'), state.values[0x0c], 7000, 'Rotação', 'rpm');
  gauge($('#g-speed'), state.values[0x0d], 200, 'Velocidade', 'km/h');
}

async function startPolling() {
  state.polling = true;
  const slow = SLOW.filter(supported);
  let i = 0, failures = 0;
  renderGauges();
  while (state.polling && state.elm) {
    try {
      for (const p of FAST.filter(supported)) {
        state.values[p] = await state.elm.readPid(p);
      }
      if (i % 10 === 0) {
        state.values.battery = await state.elm.batteryVoltage();
        updateTile('battery', state.values.battery);
      }
      if (slow.length) {
        const p = slow[i % slow.length];
        state.values[p] = await state.elm.readPid(p);
        updateTile(p, state.values[p]);
      }
      renderGauges();
      failures = 0;
    } catch (e) {
      if (++failures >= 5) return disconnected('Perdi a comunicação com o adaptador/ECU.');
    }
    i++;
    if (i % 6 === 0) renderInsights(true);
    await new Promise((r) => setTimeout(r, 50));
  }
}

// ---------- Diagnóstico ----------
async function readCodes() {
  if (!state.elm) return;
  const btn = $('#btnRead');
  btn.disabled = true; btn.textContent = 'Lendo…';
  try {
    state.dtcs = await state.elm.readDTCs();
    renderDTCs();
    renderInsights();
  } catch (e) {
    $('#dtcList').innerHTML = `<div class="ins warn">${e.message}</div>`;
  } finally {
    btn.disabled = false; btn.textContent = 'Ler códigos de erro';
  }
}

function renderDTCs() {
  const { stored, pending } = state.dtcs;
  const item = (code, kind) => {
    const causes = CAUSES[code];
    return `<div class="dtc ${kind}"><b>${code}</b><span class="tag">${kind === 'stored' ? 'armazenado' : 'pendente'}</span>
      <div>${describeDTC(code)}</div>
      ${causes ? `<ul>${causes.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}</div>`;
  };
  $('#dtcList').innerHTML = stored.length + pending.length === 0
    ? '<div class="ins ok"><b>Nenhum código de erro 🎉</b></div>'
    : stored.map((c) => item(c, 'stored')).join('') + pending.filter((c) => !stored.includes(c)).map((c) => item(c, 'pending')).join('');
}

async function clearCodes() {
  if (!state.elm) return;
  const ok = confirm('Apagar os códigos de erro?\n\n• Deixe o MOTOR DESLIGADO e a ignição LIGADA.\n• Isso também zera os monitores de emissões e as adaptações da ECU (a marcha lenta pode ficar instável por alguns km).\n• Se o defeito continuar, o código volta.');
  if (!ok) return;
  const btn = $('#btnClear');
  btn.disabled = true;
  try {
    await state.elm.clearDTCs();
    alert('Códigos apagados.');
    await readCodes();
  } catch (e) {
    alert(e.message);
  } finally {
    btn.disabled = false;
  }
}

function renderInsights(liveOnly = false) {
  const values = { ...state.values, _runtimeMin: (Date.now() - state.startedAt) / 60000 };
  const list = analyze(values, state.dtcs);
  const html = (arr) => arr.map((x) => `<div class="ins ${x.level}"><b>${x.title}</b><p>${x.detail}</p></div>`).join('');
  $('#liveAlerts').innerHTML = html(analyze(values, null).filter((x) => x.level === 'warn' || x.level === 'danger'));
  $('#insights').innerHTML = list.length ? html(list) : '<p class="muted">Sem dados suficientes ainda.</p>';
}

// ---------- Terminal ----------
$('#termForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const cmd = $('#termInput').value.trim().toUpperCase();
  if (!cmd || !state.elm) return;
  if (cmd === '04' && !confirm('Isso apaga os códigos de erro. Continuar?')) return;
  $('#termInput').value = '';
  try { await state.elm.send(cmd, 10000); } catch (err) { log('! ' + err.message); }
});

// ---------- Abas ----------
function showTab(name) {
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('main section').forEach((s) => (s.hidden = s.id !== 'tab-' + name));
}
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

$('#btnConnect').addEventListener('click', () => connect('ble'));
$('#btnDemo').addEventListener('click', () => connect('demo'));
$('#btnDisconnect').addEventListener('click', () => disconnected());
$('#btnRead').addEventListener('click', readCodes);
$('#btnClear').addEventListener('click', clearCodes);
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.elm) keepAwake(); });

if (!navigator.bluetooth) {
  $('#connectMsg').innerHTML = 'Este navegador não tem Bluetooth. No iPhone, abra este endereço no app <b>Bluefy</b> (grátis na App Store). Você ainda pode testar a demonstração.';
}
