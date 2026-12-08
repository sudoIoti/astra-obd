// Transporte simulado: finge ser um ELM327 ligado num Astra em ISO 14230 (KWP).
export class DemoTransport {
  constructor() {
    this.onData = () => {};
    this.onDisconnect = () => {};
    this.t0 = Date.now();
    this.dtcs = ['0133', '0300', '0171'];
  }
  get name() { return 'Demonstração'; }
  async connect() {}
  disconnect() {}
  write(text) {
    const cmd = text.trim().toUpperCase().replace(/\s/g, '');
    setTimeout(() => this.onData(this.reply(cmd) + '\r\r>'), cmd === '0100' ? 900 : 40 + Math.random() * 60);
  }
  hex(n, len = 2) { return Math.max(0, Math.round(n)).toString(16).toUpperCase().padStart(len, '0').slice(-len); }
  reply(cmd) {
    const t = (Date.now() - this.t0) / 1000;
    const rpm = 850 + Math.max(0, Math.sin(t / 4)) * 3200 + Math.random() * 40;
    const speed = Math.max(0, Math.sin(t / 4)) * 90;
    const temp = Math.min(92, 40 + t * 1.5);
    const map = {
      ATZ: 'ELM327 v1.5', ATDPN: 'A5', ATRV: (13.8 + Math.random() * 0.3).toFixed(1) + 'V',
      '0100': 'BUS INIT: ...OK\r4100BE3EB811', '0120': '412080000000', '0140': 'NO DATA',
      '010C': '410C' + this.hex(rpm * 4, 4), '010D': '410D' + this.hex(speed),
      '0105': '4105' + this.hex(temp + 40), '0104': '4104' + this.hex((rpm / 4000) * 200),
      '0111': '4111' + this.hex(30 + (speed / 90) * 150), '010B': '410B' + this.hex(30 + (rpm / 4000) * 60),
      '010F': '410F' + this.hex(68), '010E': '410E' + this.hex(128 + 20 + Math.random() * 10),
      '0106': '4106' + this.hex(128 + (Math.random() - 0.5) * 10), '0107': '4107' + this.hex(131),
      '0114': '4114' + this.hex(Math.random() * 180) + 'FF', '0113': '411303',
      '03': '43' + this.dtcs.concat(['0000', '0000', '0000']).slice(0, 3).join(''),
      '07': 'NO DATA',
    };
    if (cmd === '04') { this.dtcs = []; return '44'; }
    if (cmd.startsWith('AT') && !(cmd in map)) return 'OK';
    return map[cmd] ?? 'NO DATA';
  }
}
