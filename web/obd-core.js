// Lógica do ELM327 / OBD-II, independente de Bluetooth (testável no Node).

export const PIDS = {
  0x0c: { name: 'RPM', unit: 'rpm', decode: (a, b) => (a * 256 + b) / 4, max: 7000 },
  0x0d: { name: 'Velocidade', unit: 'km/h', decode: (a) => a, max: 220 },
  0x05: { name: 'Temp. água', unit: '°C', decode: (a) => a - 40, max: 130 },
  0x04: { name: 'Carga do motor', unit: '%', decode: (a) => (a * 100) / 255, max: 100 },
  0x11: { name: 'Borboleta (TPS)', unit: '%', decode: (a) => (a * 100) / 255, max: 100 },
  0x0b: { name: 'MAP', unit: 'kPa', decode: (a) => a, max: 110 },
  0x0f: { name: 'Temp. ar admissão', unit: '°C', decode: (a) => a - 40, max: 90 },
  0x0e: { name: 'Avanço ignição', unit: '°', decode: (a) => a / 2 - 64, max: 60 },
  0x06: { name: 'Correção curta (STFT)', unit: '%', decode: (a) => ((a - 128) * 100) / 128, max: 25 },
  0x07: { name: 'Correção longa (LTFT)', unit: '%', decode: (a) => ((a - 128) * 100) / 128, max: 25 },
  0x14: { name: 'Sonda lambda 1', unit: 'V', decode: (a) => a / 200, max: 1.1 },
  0x10: { name: 'Fluxo de ar (MAF)', unit: 'g/s', decode: (a, b) => (a * 256 + b) / 100, max: 200 },
  0x42: { name: 'Tensão módulo', unit: 'V', decode: (a, b) => (a * 256 + b) / 1000, max: 16 },
};

const NOISE = /^(SEARCHING\.\.\.|BUS INIT:?\s*(\.\.\.)?\s*(OK)?|OK)$/i;

/** Limpa a resposta crua do ELM327 (até o prompt '>') em linhas úteis. */
export function cleanResponse(raw, command = '') {
  const cmd = command.replace(/\s/g, '').toUpperCase();
  return raw
    .replace(/\0/g, '')
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter((l) => l && l !== '>' && !NOISE.test(l) && l.replace(/\s/g, '').toUpperCase() !== cmd);
}

export const ERRORS = ['NO DATA', 'UNABLE TO CONNECT', 'CAN ERROR', 'BUS ERROR', 'BUS BUSY', 'STOPPED', 'ERROR', '?', 'FB ERROR', 'DATA ERROR', 'BUFFER FULL'];

export function isErrorResponse(lines) {
  return lines.length === 0 || lines.some((l) => ERRORS.some((e) => l.toUpperCase().includes(e)));
}

function hexBytes(s) {
  const clean = s.replace(/[^0-9A-Fa-f]/g, '');
  const out = [];
  for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  return out;
}

/** Remove o prefixo "0:" / "1:" de frames CAN multi-quadro. */
function stripFrameIndex(line) {
  const m = line.match(/^([0-9A-F]):\s*(.*)$/i);
  return m ? { idx: parseInt(m[1], 16), data: m[2] } : { idx: null, data: line };
}

/** Extrai os bytes de dados de uma resposta modo 01 (ex: "410C1AF8" -> [0x1A,0xF8]). */
export function parseMode01(lines, pid) {
  for (const line of lines) {
    const bytes = hexBytes(stripFrameIndex(line).data);
    const i = bytes.findIndex((b, k) => b === 0x41 && bytes[k + 1] === pid);
    if (i >= 0) return bytes.slice(i + 2);
  }
  return null;
}

export function decodePid(lines, pid) {
  const def = PIDS[pid];
  const data = parseMode01(lines, pid);
  if (!def || !data || data.length === 0) return null;
  const v = def.decode(data[0], data[1] ?? 0);
  return Number.isFinite(v) ? v : null;
}

/** Interpreta a resposta de 0100/0120/0140 e devolve o conjunto de PIDs suportados. */
export function parseSupported(lines, base) {
  const out = new Set();
  const data = parseMode01(lines, base);
  if (!data || data.length < 4) return out;
  for (let byte = 0; byte < 4; byte++) {
    for (let bit = 0; bit < 8; bit++) {
      if (data[byte] & (0x80 >> bit)) out.add(base + byte * 8 + bit + 1);
    }
  }
  return out;
}

export function decodeDTC(a, b) {
  const letter = 'PCBU'[(a >> 6) & 3];
  return letter + ((a >> 4) & 3).toString() + (a & 0x0f).toString(16).toUpperCase() + b.toString(16).toUpperCase().padStart(2, '0');
}

/**
 * Interpreta respostas dos modos 03 (0x43) e 07 (0x47).
 * isCAN: protocolos 6-9 (ISO 15765) têm um byte de contagem após o 43.
 * ISO 9141 / KWP2000 mandam linhas "43 XXXX XXXX XXXX" (3 códigos por linha).
 */
export function parseDTCs(lines, isCAN, modeByte = 0x43) {
  const messages = [];
  if (isCAN) {
    let current = null;
    for (const line of lines) {
      const { idx, data } = stripFrameIndex(line);
      if (idx === null) {
        const compact = data.replace(/\s/g, '');
        if (compact.length <= 3) continue; // linha de tamanho do multi-quadro, ex "00A"
        messages.push(hexBytes(compact));
        current = null;
      } else {
        if (idx === 0 || !current) { current = []; messages.push(current); }
        current.push(...hexBytes(data));
      }
    }
  } else {
    for (const line of lines) messages.push(hexBytes(stripFrameIndex(line).data));
  }

  const codes = [];
  for (const msg of messages) {
    const start = msg.indexOf(modeByte);
    if (start < 0) continue;
    let body = msg.slice(start + 1);
    if (isCAN) {
      const count = body[0] ?? 0;
      body = body.slice(1, 1 + count * 2);
    }
    for (let i = 0; i + 1 < body.length; i += 2) {
      if (body[i] === 0 && body[i + 1] === 0) continue;
      const code = decodeDTC(body[i], body[i + 1]);
      if (!codes.includes(code)) codes.push(code);
    }
  }
  return codes;
}

export const PROTOCOLS = {
  '1': 'SAE J1850 PWM', '2': 'SAE J1850 VPW', '3': 'ISO 9141-2', '4': 'ISO 14230-4 KWP (5 baud)',
  '5': 'ISO 14230-4 KWP (rápido)', '6': 'CAN 11bit 500k', '7': 'CAN 29bit 500k', '8': 'CAN 11bit 250k', '9': 'CAN 29bit 250k',
};

export function parseProtocolNumber(lines) {
  const l = (lines[0] || '').trim().toUpperCase().replace(/^A/, '');
  return l.slice(0, 1);
}

/** Cliente ELM327 sobre um transporte com write(string) e onData(callback). */
export class ELM327 {
  constructor(transport, log = () => {}) {
    this.t = transport;
    this.log = log;
    this.buffer = '';
    this.pending = null;
    this.queue = Promise.resolve();
    this.protocol = '';
    this.supported = new Set();
    this.t.onData = (text) => {
      this.buffer += text;
      this._tryComplete();
    };
  }

  _tryComplete() {
    const i = this.buffer.indexOf('>');
    if (i < 0 || !this.pending) return;
    const raw = this.buffer.slice(0, i);
    this.buffer = this.buffer.slice(i + 1);
    const p = this.pending;
    this.pending = null;
    clearTimeout(p.timer);
    p.resolve(raw);
  }

  /** Envia um comando e espera o prompt '>'. Comandos são enfileirados. */
  send(cmd, timeoutMs = 4000) {
    const run = () => new Promise((resolve, reject) => {
      this.buffer = '';
      const timer = setTimeout(() => {
        this.pending = null;
        reject(new Error(`Sem resposta para ${cmd}`));
      }, timeoutMs);
      this.pending = { resolve: (raw) => {
        const lines = cleanResponse(raw, cmd);
        this.log(`> ${cmd}\n${lines.join('\n') || '(vazio)'}`);
        resolve(lines);
      }, timer };
      Promise.resolve(this.t.write(cmd + '\r')).catch((e) => {
        clearTimeout(timer);
        this.pending = null;
        reject(e);
      });
    });
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  get isCAN() {
    return ['6', '7', '8', '9'].includes(this.protocol);
  }

  async init() {
    await this.send('ATZ', 6000).catch(() => this.send('ATZ', 6000));
    for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATAT1', 'ATSP0']) await this.send(c);
    // A busca automática em ISO 9141 / KWP pode levar ~10 s.
    const r = await this.send('0100', 20000);
    if (isErrorResponse(r) || !parseMode01(r, 0x00)) {
      throw new Error(`A ECU não respondeu (${r.join(' ') || 'sem resposta'}). Confira se a ignição está ligada.`);
    }
    this.supported = parseSupported(r, 0x00);
    this.protocol = parseProtocolNumber(await this.send('ATDPN'));
    for (const base of [0x20, 0x40]) {
      if (!this.supported.has(base)) break;
      const more = parseSupported(await this.send('01' + hex(base)), base);
      more.forEach((p) => this.supported.add(p));
    }
    return { protocol: this.protocol, protocolName: PROTOCOLS[this.protocol] || `Protocolo ${this.protocol}`, supported: this.supported };
  }

  async readPid(pid) {
    const r = await this.send('01' + hex(pid));
    return decodePid(r, pid);
  }

  async batteryVoltage() {
    const r = await this.send('ATRV');
    const v = parseFloat((r[0] || '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(v) ? v : null;
  }

  async readDTCs() {
    const stored = await this.send('03', 8000);
    const pending = await this.send('07', 8000).catch(() => []);
    return {
      stored: stored.some((l) => l.includes('NO DATA')) ? [] : parseDTCs(stored, this.isCAN, 0x43),
      pending: pending.some((l) => l.includes('NO DATA')) ? [] : parseDTCs(pending, this.isCAN, 0x47),
    };
  }

  async clearDTCs() {
    const r = await this.send('04', 8000);
    const ok = r.some((l) => l.replace(/\s/g, '').startsWith('44'));
    if (!ok) throw new Error(`A ECU recusou apagar (${r.join(' ') || 'sem resposta'}). Deixe o motor desligado e a ignição ligada.`);
    return true;
  }
}

export function hex(n) {
  return n.toString(16).toUpperCase().padStart(2, '0');
}
