// Design tokens extracted from the Stitch prototypes in design/*/code.html.
// The visual language is a flat dark theme: hairline borders, no shadows, pill actions.
export const colors = {
  primary: '#5C7CFF',
  onPrimary: '#0B1120',
  primaryText: '#8AA2FF',
  primaryContainer: '#263454',
  onPrimaryContainer: '#FFFFFF',
  cta: '#FFFFFF',
  onCta: '#0F172A',
  secondary: '#8AA2FF',
  onSecondary: '#0F172A',
  secondaryContainer: '#24314A',
  onSecondaryContainer: '#CDD0D6',
  background: '#17202E',
  onBackground: '#FFFFFF',
  surface: '#202A3E',
  surfaceLow: '#17202E',
  surfaceContainer: '#202A3E',
  surfaceHigh: '#2A364F',
  text: '#FFFFFF',
  muted: '#CDD0D6',
  subtle: '#8F9BB3',
  outline: '#3B4A68',
  outlineVariant: '#2C3952',
  income: '#34EDB3',
  onIncome: '#06281E',
  incomeText: '#34EDB3',
  incomeContainer: '#223F4C',
  onIncomeContainer: '#34EDB3',
  expense: '#FF6B6B',
  onExpense: '#1F0707',
  expenseText: '#FF6B6B',
  expenseContainer: '#3B3243',
  onExpenseContainer: '#FF6F6F',
  budget: '#FBBF24',
  onBudget: '#231902',
  budgetText: '#FBBF24',
  budgetContainer: '#3B3C3B',
  onBudgetContainer: '#FBBF24',
  savings: '#5C7CFF',
  onSavings: '#0B1120',
  savingsText: '#8AA2FF',
  savingsContainer: '#283556',
  onSavingsContainer: '#CDD0D6',
  scrim: '#17202ECC',
} as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const radii = { sm: 8, input: 10, md: 12, lg: 15, xl: 15, xxl: 20, pill: 80 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, page: 16, section: 20 } as const;

// Fills for charts, in the order used by the Stitch dashboard donut.
export const chartPalette = [
  colors.primary,
  colors.budget,
  colors.income,
  colors.primaryText,
  colors.expense,
  '#B794F6',
  '#4FD1C5',
  '#F6AD55',
] as const;

// Swatches offered when creating categories or savings (same order as the Stitch prototype).
export const swatchPalette = [colors.primary, colors.secondary, colors.budget, colors.income, colors.expense] as const;

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(red: number, green: number, blue: number): number {
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

/**
 * Stored category colors were chosen for the former light theme. Lighten dark ones
 * just enough to stay legible on dark surfaces without changing the persisted value.
 */
export function tintForDark(hex: string, minimumLuminance = 0.3): string {
  const match = /^#([0-9A-Fa-f]{6})$/.exec(hex);
  if (!match) return colors.primaryText;
  const value = match[1];
  const base = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
  for (let mix = 0; mix <= 10; mix += 1) {
    const ratio = mix / 10;
    const mixed = base.map((component) => Math.round(component + (255 - component) * ratio));
    if (luminance(mixed[0], mixed[1], mixed[2]) >= minimumLuminance) {
      return `#${mixed.map((component) => component.toString(16).padStart(2, '0')).join('')}`;
    }
  }
  return '#FFFFFF';
}
