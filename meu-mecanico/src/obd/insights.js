// Gera recomendações a partir dos códigos de erro e das leituras ao vivo.
// Regras conservadoras para motor aspirado a gasolina/etanol (Astra 2.0 flex).

// Causas prováveis dos códigos mais comuns, da mais provável para a menos.
export const CAUSES = {
  P0101: ['Filtro de ar sujo', 'Sensor MAF sujo (limpar com spray próprio)', 'Entrada falsa de ar após o sensor'],
  P0106: ['Mangueira do MAP rachada ou solta', 'Sensor MAP com defeito', 'Vazamento de vácuo'],
  P0107: ['Conector do MAP solto/oxidado', 'Fio rompido', 'Sensor MAP com defeito'],
  P0108: ['Conector do MAP oxidado', 'Curto no chicote', 'Sensor MAP com defeito'],
  P0112: ['Conector do sensor de ar solto', 'Sensor IAT com defeito'],
  P0113: ['Conector do sensor de ar solto', 'Fio rompido', 'Sensor IAT com defeito'],
  P0117: ['Sensor de temperatura da água com defeito', 'Curto no chicote'],
  P0118: ['Conector do sensor de temperatura solto/oxidado', 'Sensor com defeito'],
  P0121: ['TPS desgastado (pista gasta)', 'Corpo de borboleta sujo', 'Conector oxidado'],
  P0122: ['Conector do TPS solto', 'TPS com defeito'], P0123: ['Conector do TPS', 'TPS com defeito'],
  P0125: ['Válvula termostática presa aberta', 'Nível baixo de líquido de arrefecimento', 'Sensor de temperatura'],
  P0128: ['Válvula termostática presa aberta', 'Sensor de temperatura da água'],
  P0130: ['Sonda lambda com defeito', 'Chicote da sonda danificado (perto do escapamento)'],
  P0131: ['Vazamento no escapamento antes da sonda', 'Sonda lambda com defeito', 'Mistura pobre'],
  P0132: ['Sonda lambda contaminada', 'Mistura rica', 'Curto no chicote'],
  P0133: ['Sonda lambda velha/lenta (troca comum após 80-100 mil km)', 'Vazamento no escapamento', 'Combustível adulterado'],
  P0134: ['Sonda lambda com defeito', 'Conector solto'],
  P0135: ['Aquecedor da sonda queimado (trocar a sonda)', 'Fusível da sonda'],
  P0171: ['Entrada falsa de ar (mangueiras de vácuo, junta do coletor)', 'Bomba de combustível fraca / filtro entupido', 'Bicos injetores sujos', 'Sensor MAP'],
  P0172: ['Bicos injetores pingando', 'Regulador de pressão de combustível', 'Filtro de ar muito sujo', 'Sonda lambda'],
  P0201: ['Conector do bico 1', 'Bico injetor 1 com defeito'], P0202: ['Conector do bico 2', 'Bico injetor 2 com defeito'],
  P0203: ['Conector do bico 3', 'Bico injetor 3 com defeito'], P0204: ['Conector do bico 4', 'Bico injetor 4 com defeito'],
  P0300: ['Velas gastas', 'Cabos de vela', 'Bobina de ignição', 'Combustível ruim/adulterado', 'Entrada falsa de ar'],
  P0301: ['Vela ou cabo do cilindro 1', 'Bobina', 'Bico injetor 1', 'Compressão baixa'],
  P0302: ['Vela ou cabo do cilindro 2', 'Bobina', 'Bico injetor 2', 'Compressão baixa'],
  P0303: ['Vela ou cabo do cilindro 3', 'Bobina', 'Bico injetor 3', 'Compressão baixa'],
  P0304: ['Vela ou cabo do cilindro 4', 'Bobina', 'Bico injetor 4', 'Compressão baixa'],
  P0325: ['Conector do sensor de detonação', 'Sensor com torque de aperto errado', 'Sensor com defeito'],
  P0335: ['Sensor de rotação com defeito', 'Roda fônica danificada', 'Chicote'],
  P0340: ['Sensor de fase com defeito', 'Correia dentada fora do ponto', 'Chicote'],
  P0351: ['Bobina de ignição', 'Conector da bobina'], P0352: ['Bobina de ignição', 'Conector da bobina'],
  P0420: ['Catalisador gasto', 'Sonda lambda traseira', 'Vazamento no escapamento', 'Falhas de combustão danificaram o catalisador'],
  P0443: ['Válvula do cânister com defeito', 'Conector solto'],
  P0500: ['Sensor de velocidade (no câmbio)', 'Chicote', 'Painel de instrumentos'],
  P0505: ['Corpo de borboleta / atuador de marcha lenta sujo', 'Atuador com defeito', 'Entrada falsa de ar'],
  P0506: ['Corpo de borboleta sujo', 'Atuador de marcha lenta'], P0507: ['Entrada falsa de ar', 'Atuador de marcha lenta'],
  P0562: ['Bateria fraca', 'Alternador/regulador de tensão', 'Cabo terra com mau contato'],
  P0563: ['Regulador de tensão do alternador com defeito'],
};

const LEVEL = { ok: 0, info: 1, warn: 2, danger: 3 };

/**
 * values: { [pid]: number }, 'battery': number, dtcs: { stored:[], pending:[] }
 * Retorna lista de { level: 'info'|'warn'|'danger'|'ok', title, detail }.
 */
export function analyze(values = {}, dtcs = null) {
  const out = [];
  const v = (k) => (typeof values[k] === 'number' ? values[k] : null);
  const rpm = v(0x0c), temp = v(0x05), stft = v(0x06), ltft = v(0x07), bat = v('battery');
  const iat = v(0x0f), map = v(0x0b), load = v(0x04), speed = v(0x0d);
  const running = rpm != null && rpm > 400;

  if (temp != null) {
    if (temp >= 110) out.push({ level: 'danger', title: `Motor superaquecendo (${temp.toFixed(0)} °C)`, detail: 'Pare o carro e desligue o motor. Não abra o reservatório quente. Verifique nível de água, ventoinha, válvula termostática e bomba d\'água.' });
    else if (temp >= 104) out.push({ level: 'warn', title: `Temperatura alta (${temp.toFixed(0)} °C)`, detail: 'Acima do normal (≈ 88–100 °C). Veja se a ventoinha liga, o nível do líquido e se há vazamentos.' });
    else if (running && temp < 70 && (values._runtimeMin ?? 0) > 15) out.push({ level: 'warn', title: `Motor não esquenta (${temp.toFixed(0)} °C após 15 min)`, detail: 'Provável válvula termostática presa aberta. Aumenta consumo e desgaste.' });
  }

  if (bat != null) {
    if (running && bat < 13.0) out.push({ level: 'warn', title: `Carga baixa com motor ligado (${bat.toFixed(1)} V)`, detail: 'Com o motor funcionando o normal é 13,5–14,6 V. Verifique alternador, correia e cabos da bateria.' });
    else if (running && bat > 15.0) out.push({ level: 'danger', title: `Tensão alta (${bat.toFixed(1)} V)`, detail: 'Regulador do alternador pode estar com defeito; isso danifica bateria e módulos.' });
    else if (!running && bat < 12.2) out.push({ level: 'warn', title: `Bateria fraca (${bat.toFixed(1)} V desligado)`, detail: 'Com o motor desligado o normal é 12,4–12,8 V. Pode ser bateria velha ou consumo parado.' });
  }

  if (running) {
    const total = (stft ?? 0) + (ltft ?? 0);
    if (stft != null || ltft != null) {
      if (total > 15) out.push({ level: 'warn', title: `Mistura pobre: ECU somando ${total.toFixed(0)}% de combustível`, detail: 'Suspeite de entrada falsa de ar (mangueiras de vácuo, junta do coletor), bomba/filtro de combustível ou bicos sujos.' });
      else if (total < -15) out.push({ level: 'warn', title: `Mistura rica: ECU tirando ${(-total).toFixed(0)}% de combustível`, detail: 'Suspeite de bico pingando, regulador de pressão, filtro de ar entupido ou sonda lambda.' });
      else if (ltft != null && Math.abs(ltft) > 10) out.push({ level: 'info', title: `Correção longa em ${ltft.toFixed(0)}%`, detail: 'Ainda aceitável, mas fique de olho. Normal é entre -10% e +10%. Em carro flex muda um pouco ao trocar etanol/gasolina.' });
    }
    if (map != null && rpm < 1000 && speed === 0 && map > 50) out.push({ level: 'info', title: `Vácuo fraco em marcha lenta (MAP ${map.toFixed(0)} kPa)`, detail: 'Em marcha lenta o normal é ~25–45 kPa. Pode indicar entrada falsa de ar, ponto atrasado ou compressão baixa.' });
    if (rpm < 1000 && speed === 0 && (rpm < 600 || rpm > 1100)) out.push({ level: 'info', title: `Marcha lenta fora do normal (${rpm.toFixed(0)} rpm)`, detail: 'Com o motor quente costuma ficar entre 750 e 950 rpm. Limpeza do corpo de borboleta costuma resolver.' });
  }
  if (iat != null && temp != null && iat > 65) out.push({ level: 'info', title: `Ar de admissão quente (${iat.toFixed(0)} °C)`, detail: 'Normal em trânsito parado; se for constante, confira o duto de ar e o sensor.' });

  if (dtcs) {
    const all = [...new Set([...(dtcs.stored || []), ...(dtcs.pending || [])])];
    const misfire = all.filter((c) => /^P030[0-4]$/.test(c));
    if (misfire.length) out.push({ level: 'danger', title: 'Falha de combustão registrada', detail: 'Evite cargas altas até resolver: falha contínua superaquece e destrói o catalisador. Comece por velas, cabos e bobina.' });
    if (all.includes('P0171') && all.some((c) => /^P01(3|4)/.test(c))) out.push({ level: 'info', title: 'Mistura pobre + sonda lambda', detail: 'Os dois juntos costumam ter a mesma origem: resolva primeiro a entrada falsa de ar antes de trocar a sonda.' });
    if ((dtcs.pending || []).length && !(dtcs.stored || []).length) out.push({ level: 'info', title: 'Só há códigos pendentes', detail: 'A ECU detectou uma falha uma vez mas ainda não confirmou. Se repetir, vira código armazenado e acende a luz.' });
    if (!all.length) out.push({ level: 'ok', title: 'Nenhum código de erro', detail: 'A ECU não tem falhas registradas.' });
  }

  if (!out.length && running) out.push({ level: 'ok', title: 'Leituras dentro do normal', detail: 'Nada fora do esperado nos sensores lidos.' });
  return out.sort((a, b) => LEVEL[b.level] - LEVEL[a.level]);
}
