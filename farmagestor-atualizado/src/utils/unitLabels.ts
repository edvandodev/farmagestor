const UNIT_LABELS: Record<string, string> = {
  UN: 'Unidade',
  UND: 'Unidade',
  UNID: 'Unidade',
  CX: 'Caixa',
  FD: 'Fardo',
  PC: 'Pacote',
  PCT: 'Pacote',
  FR: 'Frasco',
  CT: 'Cartela',
  CAR: 'Cartela',
  AMP: 'Ampola',
  BL: 'Blister',
  KG: 'Quilo',
  G: 'Grama',
  MG: 'Miligrama',
  ML: 'Mililitro',
  L: 'Litro',
};

const UNIT_PLURALS: Record<string, string> = {
  Unidade: 'unidades',
  Caixa: 'caixas',
  Fardo: 'fardos',
  Pacote: 'pacotes',
  Frasco: 'frascos',
  Cartela: 'cartelas',
  Ampola: 'ampolas',
  Blister: 'blisters',
  Quilo: 'quilos',
  Grama: 'gramas',
  Miligrama: 'miligramas',
  Mililitro: 'mililitros',
  Litro: 'litros',
};

export const normalizeUnit = (unit: string) => {
  return (unit || '').trim().toUpperCase();
};

export const getUnitLabel = (unit: string) => {
  const normalized = normalizeUnit(unit);
  if (!normalized) return 'Unidade';
  if (UNIT_LABELS[normalized]) return UNIT_LABELS[normalized];
  const trimmed = unit.trim();
  if (/^[A-Z0-9]{1,4}$/.test(normalized) && trimmed.toUpperCase() === normalized) return normalized;
  return trimmed || normalized;
};

export const getUnitLabelPlural = (unit: string, quantity?: number) => {
  const label = getUnitLabel(unit);
  if (quantity === 1) return label.toLowerCase();
  return UNIT_PLURALS[label] || `${label.toLowerCase()}s`;
};
