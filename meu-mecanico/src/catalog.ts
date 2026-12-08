// Catálogo de serviços, categorias e documentos.
// Intervalos sugeridos para um Astra 2.0 8V flex em uso urbano brasileiro (uso severo).
// São pontos de partida: o usuário pode editar cada um no Plano de manutenção.

export interface ServiceType {
  key: string;
  label: string;
  short: string;
  icon: string;
  everyKm: number;
  everyMonths: number;
  enabled: boolean;
  tip?: string;
}

export const SERVICE_TYPES: ServiceType[] = [
  { key: 'oleo', label: 'Troca de óleo do motor', short: 'Óleo', icon: 'droplet', everyKm: 5000, everyMonths: 6, enabled: true,
    tip: 'Em uso urbano (trânsito, trajetos curtos, etanol) vale o intervalo de uso severo. Use a especificação do manual.' },
  { key: 'filtro_oleo', label: 'Filtro de óleo', short: 'Filtro de óleo', icon: 'filter', everyKm: 5000, everyMonths: 6, enabled: true,
    tip: 'Troque junto com o óleo.' },
  { key: 'filtro_ar', label: 'Filtro de ar do motor', short: 'Filtro de ar', icon: 'wind', everyKm: 10000, everyMonths: 12, enabled: true,
    tip: 'Filtro sujo aumenta consumo e pode gerar código P0171/P0101.' },
  { key: 'filtro_comb', label: 'Filtro de combustível', short: 'Filtro de comb.', icon: 'fuel', everyKm: 10000, everyMonths: 12, enabled: true,
    tip: 'Em carro flex com etanol, filtro entupido causa falhas e partida difícil.' },
  { key: 'filtro_cabine', label: 'Filtro de cabine (ar-condicionado)', short: 'Filtro de cabine', icon: 'fan', everyKm: 10000, everyMonths: 12, enabled: true },
  { key: 'velas', label: 'Velas de ignição', short: 'Velas', icon: 'zap', everyKm: 30000, everyMonths: 36, enabled: true,
    tip: 'Velas gastas são a causa nº 1 de falha de combustão (P0300).' },
  { key: 'cabos', label: 'Cabos de vela', short: 'Cabos de vela', icon: 'cable', everyKm: 40000, everyMonths: 48, enabled: true },
  { key: 'correia', label: 'Correia dentada + tensor', short: 'Correia dentada', icon: 'cog', everyKm: 50000, everyMonths: 48, enabled: true,
    tip: 'Se a correia dentada romper, o motor pode ser danificado. No 2.0 8V ela também move a bomba d\'água: vale trocar tudo junto.' },
  { key: 'correia_acess', label: 'Correia do alternador', short: 'Correia alternador', icon: 'refresh', everyKm: 40000, everyMonths: 48, enabled: true },
  { key: 'arrefecimento', label: 'Líquido de arrefecimento', short: 'Arrefecimento', icon: 'thermometer', everyKm: 40000, everyMonths: 24, enabled: true,
    tip: 'Use aditivo do tipo indicado no manual, nunca só água.' },
  { key: 'freio_fluido', label: 'Fluido de freio', short: 'Fluido de freio', icon: 'disc', everyKm: 0, everyMonths: 24, enabled: true,
    tip: 'O fluido absorve umidade com o tempo, mesmo com pouco uso.' },
  { key: 'freios', label: 'Revisão dos freios (pastilhas e discos)', short: 'Freios', icon: 'octagon', everyKm: 10000, everyMonths: 12, enabled: true },
  { key: 'alinhamento', label: 'Alinhamento e balanceamento', short: 'Alinhamento', icon: 'crosshair', everyKm: 10000, everyMonths: 12, enabled: true },
  { key: 'rodizio', label: 'Rodízio de pneus', short: 'Rodízio', icon: 'rotate', everyKm: 10000, everyMonths: 12, enabled: true },
  { key: 'pneus', label: 'Troca de pneus', short: 'Pneus', icon: 'circle-dot', everyKm: 50000, everyMonths: 60, enabled: true,
    tip: 'Troque também se o sulco chegar a 1,6 mm (marca TWI) ou se tiver bolhas.' },
  { key: 'bateria', label: 'Bateria', short: 'Bateria', icon: 'battery', everyKm: 0, everyMonths: 36, enabled: true,
    tip: 'Com o motor desligado o normal é 12,4 a 12,8 V. O diagnóstico OBD mede isso.' },
  { key: 'limpeza_bicos', label: 'Limpeza de bicos e corpo de borboleta', short: 'Limpeza de bicos', icon: 'sparkles', everyKm: 30000, everyMonths: 24, enabled: true },
  { key: 'ar_cond', label: 'Higienização do ar-condicionado', short: 'Higienização A/C', icon: 'snowflake', everyKm: 0, everyMonths: 12, enabled: true },
  { key: 'amortecedores', label: 'Amortecedores', short: 'Amortecedores', icon: 'arrows-v', everyKm: 60000, everyMonths: 0, enabled: false },
  { key: 'cambio', label: 'Óleo do câmbio', short: 'Óleo do câmbio', icon: 'settings', everyKm: 60000, everyMonths: 0, enabled: false },
  { key: 'revisao', label: 'Revisão geral', short: 'Revisão', icon: 'clipboard', everyKm: 10000, everyMonths: 12, enabled: true },
  { key: 'outro', label: 'Outro serviço', short: 'Outro', icon: 'wrench', everyKm: 0, everyMonths: 0, enabled: false },
];

export const SERVICE_BY_KEY: Record<string, ServiceType> = Object.fromEntries(SERVICE_TYPES.map((s) => [s.key, s]));

export interface Category { key: string; label: string; icon: string; color: string }

/** Categorias de gasto. Combustível e manutenção vêm dos próprios registros. */
export const CATEGORIES: Category[] = [
  { key: 'combustivel', label: 'Combustível', icon: 'fuel', color: '#ff8a3d' },
  { key: 'manutencao', label: 'Manutenção', icon: 'wrench', color: '#5b8cff' },
  { key: 'impostos', label: 'IPVA e taxas', icon: 'landmark', color: '#b07cff' },
  { key: 'seguro', label: 'Seguro', icon: 'shield', color: '#2ec4b6' },
  { key: 'multa', label: 'Multas', icon: 'alert', color: '#ff5c7a' },
  { key: 'estacionamento', label: 'Estacionamento', icon: 'parking', color: '#f5c542' },
  { key: 'pedagio', label: 'Pedágio', icon: 'road', color: '#8bd450' },
  { key: 'lavagem', label: 'Lavagem e estética', icon: 'sparkles', color: '#4cc9f0' },
  { key: 'acessorios', label: 'Peças e acessórios', icon: 'package', color: '#ff9fd2' },
  { key: 'financiamento', label: 'Financiamento', icon: 'banknote', color: '#9aa5b8' },
  { key: 'outros', label: 'Outros', icon: 'more', color: '#7d8597' },
];
export const CATEGORY_BY_KEY: Record<string, Category> = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));
/** Categorias que o usuário escolhe ao lançar um gasto avulso. */
export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.key !== 'combustivel' && c.key !== 'manutencao');

export interface DocType { key: string; label: string; icon: string; category: string; repeat: boolean }
export const DOC_TYPES: DocType[] = [
  { key: 'ipva', label: 'IPVA', icon: 'landmark', category: 'impostos', repeat: true },
  { key: 'licenciamento', label: 'Licenciamento (CRLV)', icon: 'file-check', category: 'impostos', repeat: true },
  { key: 'seguro', label: 'Seguro', icon: 'shield', category: 'seguro', repeat: true },
  { key: 'multa', label: 'Multa', icon: 'alert', category: 'multa', repeat: false },
  { key: 'cnh', label: 'CNH (validade)', icon: 'id-card', category: 'impostos', repeat: false },
  { key: 'vistoria', label: 'Vistoria / inspeção', icon: 'clipboard', category: 'impostos', repeat: false },
  { key: 'parcela', label: 'Parcela / financiamento', icon: 'banknote', category: 'financiamento', repeat: false },
  { key: 'outro', label: 'Outro', icon: 'file', category: 'outros', repeat: false },
];
export const DOC_BY_KEY: Record<string, DocType> = Object.fromEntries(DOC_TYPES.map((d) => [d.key, d]));

export const FUEL_LABEL: Record<string, string> = { gasolina: 'Gasolina', etanol: 'Etanol', diesel: 'Diesel', gnv: 'GNV', misto: 'Misto' };
export const FUEL_COLOR: Record<string, string> = { gasolina: '#ff8a3d', etanol: '#3ddc97', diesel: '#9aa5b8', gnv: '#4cc9f0', misto: '#b07cff' };
