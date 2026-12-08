// Transporte Bluetooth Low Energy (Web Bluetooth) para adaptadores ELM327 BLE 4.0.
// Funciona no Bluefy (iPhone) e no Chrome/Edge (Android, Windows, Mac).

// Serviços usados pelos clones ELM327 BLE mais comuns + OBDLink/vLinker.
const KNOWN_SERVICES = [
  0xfff0, 0xffe0, 0x18f0, 0xffb0, 0xfee7,
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

export class BLETransport {
  constructor() {
    this.onData = () => {};
    this.onDisconnect = () => {};
    this.decoder = new TextDecoder();
    this.encoder = new TextEncoder();
  }

  get name() {
    return this.device?.name || 'Adaptador BLE';
  }

  async connect() {
    if (!navigator.bluetooth) {
      throw new Error('Este navegador não tem Bluetooth. No iPhone use o app Bluefy; no Android/PC use o Chrome.');
    }
    this.device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: KNOWN_SERVICES,
    });
    this.device.addEventListener('gattserverdisconnected', () => this.onDisconnect());
    const server = await this.device.gatt.connect();
    const services = await server.getPrimaryServices();

    let best = null;
    for (const s of services) {
      let chars = [];
      try { chars = await s.getCharacteristics(); } catch { continue; }
      const notify = chars.find((c) => c.properties.notify || c.properties.indicate);
      const write = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (notify && write) { best = { notify, write }; break; }
      if (!best && (notify || write)) best = { notify, write };
    }
    if (!best?.notify || !best?.write) {
      throw new Error('Não achei o canal serial do adaptador. Ele é mesmo um ELM327 BLE?');
    }
    this.notifyChar = best.notify;
    this.writeChar = best.write;
    await this.notifyChar.startNotifications();
    this.notifyChar.addEventListener('characteristicvaluechanged', (e) => {
      this.onData(this.decoder.decode(e.target.value));
    });
  }

  async write(text) {
    const bytes = this.encoder.encode(text);
    const p = this.writeChar.properties;
    for (let i = 0; i < bytes.length; i += 20) {
      const chunk = bytes.slice(i, i + 20);
      if (p.write && this.writeChar.writeValueWithResponse) await this.writeChar.writeValueWithResponse(chunk);
      else if (!p.write && this.writeChar.writeValueWithoutResponse) await this.writeChar.writeValueWithoutResponse(chunk);
      else await this.writeChar.writeValue(chunk);
    }
  }

  disconnect() {
    try { this.device?.gatt?.disconnect(); } catch {}
  }
}
