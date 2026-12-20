// Visual minimalista: branco, quase-preto e um único vermelho para descontos.
export const colors = {
  background: '#FFFFFF',
  surface: '#F5F5F6', // fundo de imagem, busca e chips
  hairline: '#ECECEE', // linhas divisórias finas
  text: '#111113',
  muted: '#6E6E73',
  subtle: '#A1A1A6',
  primary: '#111113', // ação principal = preto
  onPrimary: '#FFFFFF',
  accent: '#E5484D', // desconto
  success: '#1A7F37', // frete grátis
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 20,
  xl: 28,
} as const;

export const radius = {
  sm: 8,
  md: 14,
  pill: 999,
} as const;
