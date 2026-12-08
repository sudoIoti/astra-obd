// Descrições em português dos códigos genéricos mais comuns (P0xxx).
const CODES = {
  P0100: 'Sensor de fluxo de ar (MAF): circuito', P0101: 'Sensor MAF: faixa/desempenho',
  P0102: 'Sensor MAF: sinal baixo', P0103: 'Sensor MAF: sinal alto',
  P0105: 'Sensor de pressão do coletor (MAP): circuito', P0106: 'Sensor MAP: faixa/desempenho',
  P0107: 'Sensor MAP: sinal baixo', P0108: 'Sensor MAP: sinal alto',
  P0110: 'Sensor de temperatura do ar (IAT): circuito', P0112: 'Sensor IAT: sinal baixo', P0113: 'Sensor IAT: sinal alto',
  P0115: 'Sensor de temperatura da água (ECT): circuito', P0116: 'Sensor ECT: faixa/desempenho',
  P0117: 'Sensor ECT: sinal baixo', P0118: 'Sensor ECT: sinal alto',
  P0120: 'Sensor de posição da borboleta (TPS): circuito', P0121: 'TPS: faixa/desempenho',
  P0122: 'TPS: sinal baixo', P0123: 'TPS: sinal alto',
  P0125: 'Temperatura insuficiente para malha fechada (válvula termostática?)',
  P0128: 'Motor demorando a esquentar (válvula termostática)',
  P0130: 'Sonda lambda 1: circuito', P0131: 'Sonda lambda 1: tensão baixa', P0132: 'Sonda lambda 1: tensão alta',
  P0133: 'Sonda lambda 1: resposta lenta', P0134: 'Sonda lambda 1: sem atividade',
  P0135: 'Sonda lambda 1: aquecedor', P0136: 'Sonda lambda 2: circuito', P0141: 'Sonda lambda 2: aquecedor',
  P0170: 'Correção de combustível: falha', P0171: 'Mistura pobre (falta combustível ou entrada falsa de ar)',
  P0172: 'Mistura rica (excesso de combustível)',
  P0201: 'Bico injetor 1: circuito', P0202: 'Bico injetor 2: circuito', P0203: 'Bico injetor 3: circuito', P0204: 'Bico injetor 4: circuito',
  P0230: 'Bomba de combustível: circuito do relé',
  P0300: 'Falha de combustão aleatória/múltiplos cilindros', P0301: 'Falha de combustão no cilindro 1',
  P0302: 'Falha de combustão no cilindro 2', P0303: 'Falha de combustão no cilindro 3', P0304: 'Falha de combustão no cilindro 4',
  P0325: 'Sensor de detonação: circuito', P0327: 'Sensor de detonação: sinal baixo', P0328: 'Sensor de detonação: sinal alto',
  P0335: 'Sensor de rotação (CKP): circuito', P0336: 'Sensor de rotação: faixa/desempenho',
  P0340: 'Sensor de fase (CMP): circuito',
  P0351: 'Bobina de ignição A: circuito', P0352: 'Bobina de ignição B: circuito',
  P0400: 'EGR: fluxo', P0420: 'Catalisador: eficiência abaixo do limite',
  P0440: 'Sistema de evaporação (cânister): falha', P0443: 'Válvula do cânister: circuito',
  P0500: 'Sensor de velocidade (VSS): circuito', P0501: 'Sensor de velocidade: faixa/desempenho',
  P0505: 'Controle de marcha lenta (IAC): falha', P0506: 'Marcha lenta abaixo do esperado', P0507: 'Marcha lenta acima do esperado',
  P0560: 'Tensão do sistema (bateria/alternador)', P0562: 'Tensão do sistema baixa', P0563: 'Tensão do sistema alta',
  P0601: 'Módulo de injeção: erro de memória', P0605: 'Módulo de injeção: erro interno',
};

const GROUPS = {
  P00: 'Medição de ar/combustível ou emissões auxiliares', P01: 'Medição de ar e combustível', P02: 'Injeção de combustível',
  P03: 'Ignição ou falha de combustão', P04: 'Controle de emissões', P05: 'Velocidade, marcha lenta ou entradas auxiliares',
  P06: 'Módulo de injeção (ECU) ou saídas', P07: 'Câmbio/transmissão', P08: 'Câmbio/transmissão',
};

export function describeDTC(code) {
  if (CODES[code]) return CODES[code];
  const manuf = code[1] !== '0' ? ' (código específico do fabricante)' : '';
  const g = code[0] === 'P' ? GROUPS['P0' + code[2]] : null;
  if (g) return g + manuf;
  const sys = { C: 'Chassi (freios, suspensão)', B: 'Carroceria (airbag, conforto)', U: 'Rede de comunicação entre módulos' }[code[0]];
  return sys ? sys + manuf : 'Código desconhecido';
}
