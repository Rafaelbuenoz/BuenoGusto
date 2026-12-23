export type UnitKind = 'mass' | 'volume' | 'count' | 'household' | 'package'

export type UnitDefinition = {
  label: string
  symbol: string
  kind: UnitKind
  baseFactor: number
  aliases: string[]
}

export const MEASUREMENT_UNITS: UnitDefinition[] = [
  { label: 'Miligrama', symbol: 'mg', kind: 'mass', baseFactor: 0.001, aliases: ['miligramas'] },
  { label: 'Grama', symbol: 'g', kind: 'mass', baseFactor: 1, aliases: ['gr', 'grama', 'gramas'] },
  { label: 'Quilograma', symbol: 'kg', kind: 'mass', baseFactor: 1000, aliases: ['quilo', 'quilos', 'quilo(s)', 'quilograma', 'quilogramas'] },
  { label: 'Mililitro', symbol: 'ml', kind: 'volume', baseFactor: 1, aliases: ['mililitro', 'mililitros'] },
  { label: 'Litro', symbol: 'l', kind: 'volume', baseFactor: 1000, aliases: ['litro', 'litros'] },
  { label: 'Unidade', symbol: 'un', kind: 'count', baseFactor: 1, aliases: ['unidade', 'unidades', 'und'] },
  { label: 'Colher de chá', symbol: 'colher de chá', kind: 'household', baseFactor: 1, aliases: ['colher de cha', 'colheres de chá', 'colheres de cha', 'cchá', 'cc'] },
  { label: 'Colher de sopa', symbol: 'colher de sopa', kind: 'household', baseFactor: 1, aliases: ['colheres de sopa', 'csopa', 'c sopa'] },
  { label: 'Xícara', symbol: 'xícara', kind: 'household', baseFactor: 1, aliases: ['xicara', 'xícaras', 'xicaras', 'chávena', 'chavena'] },
  { label: 'Copo', symbol: 'copo', kind: 'household', baseFactor: 1, aliases: ['copos'] },
  { label: 'Pitada', symbol: 'pitada', kind: 'household', baseFactor: 1, aliases: ['pitadas'] },
  { label: 'A gosto', symbol: 'a gosto', kind: 'household', baseFactor: 1, aliases: ['quanto baste', 'qb', 'q.b.'] },
  { label: 'Pacote', symbol: 'pacote', kind: 'package', baseFactor: 1, aliases: ['pacotes'] },
  { label: 'Lata', symbol: 'lata', kind: 'package', baseFactor: 1, aliases: ['latas'] },
  { label: 'Caixa', symbol: 'caixa', kind: 'package', baseFactor: 1, aliases: ['caixas'] },
  { label: 'Fatia', symbol: 'fatia', kind: 'count', baseFactor: 1, aliases: ['fatias'] },
  { label: 'Dente', symbol: 'dente', kind: 'count', baseFactor: 1, aliases: ['dentes'] },
  { label: 'Ramo', symbol: 'ramo', kind: 'count', baseFactor: 1, aliases: ['ramos'] },
]

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')

export function canonicalUnit(value: string): string {
  const normalized = normalize(value)
  const found = MEASUREMENT_UNITS.find(unit => normalize(unit.symbol) === normalized || normalize(unit.label) === normalized || unit.aliases.some(alias => normalize(alias) === normalized))
  return found?.symbol || value.trim()
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  const rounded = Math.round(value * 1000) / 1000
  const fractions: [number, string][] = [[0.125, '⅛'], [0.25, '¼'], [0.333, '⅓'], [0.5, '½'], [0.667, '⅔'], [0.75, '¾']]
  const whole = Math.floor(rounded)
  const fraction = rounded - whole
  const match = fractions.find(([amount]) => Math.abs(fraction - amount) < 0.015)
  if (match) return whole ? whole + ' ' + match[1] : match[1]
  return Number(rounded.toFixed(3)).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}

export function formatMeasurement(amount: number, unit: string): string {
  let canonical = canonicalUnit(unit)
  let quantity = amount
  let useMetricDecimal = false

  if (canonical === 'g' && Math.abs(quantity) >= 1000) { quantity /= 1000; canonical = 'kg'; useMetricDecimal = true }
  else if (canonical === 'mg' && Math.abs(quantity) >= 1000) { quantity /= 1000; canonical = 'g'; useMetricDecimal = true }
  else if (canonical === 'ml' && Math.abs(quantity) >= 1000) { quantity /= 1000; canonical = 'l'; useMetricDecimal = true }

  const plural: Record<string, string> = {
    'colher de chá': 'colheres de chá',
    'colher de sopa': 'colheres de sopa',
    'xícara': 'xícaras',
    'copo': 'copos',
    'pitada': 'pitadas',
    'pacote': 'pacotes',
    'lata': 'latas',
    'caixa': 'caixas',
    'fatia': 'fatias',
    'dente': 'dentes',
    'ramo': 'ramos'
  }
  const label = Math.abs(quantity - 1) < 0.0001 ? canonical : (plural[canonical] || canonical)
  const formattedQuantity = useMetricDecimal
    ? Number(quantity.toFixed(3)).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
    : formatQuantity(quantity)
  return formattedQuantity + ' ' + label
}

export function convertMeasurement(amount: number, from: string, to: string): number | null {
  const source = MEASUREMENT_UNITS.find(unit => unit.symbol === canonicalUnit(from))
  const target = MEASUREMENT_UNITS.find(unit => unit.symbol === canonicalUnit(to))
  if (!source || !target || source.kind !== target.kind || !['mass', 'volume'].includes(source.kind)) return null
  return amount * source.baseFactor / target.baseFactor
}

export function scaleIngredientAmount(amount: number, originalServings: number, targetServings: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(originalServings) || originalServings <= 0 || !Number.isFinite(targetServings)) return amount
  return amount * targetServings / originalServings
}
