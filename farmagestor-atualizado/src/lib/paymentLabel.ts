/** Mantém o código original das vendas e traduz também os lançamentos antigos. */
export function paymentLabel(value?: string | null): string {
  switch (value) {
    case 'Fiado': return 'Prazo';
    case 'Entrada de fiado':
    case 'Entrada de venda fiado':
    case 'Entrada da venda fiada': return 'Entrada de venda a prazo';
    case 'Venda fiada': return 'Venda a prazo';
    default: return value ?? '';
  }
}
