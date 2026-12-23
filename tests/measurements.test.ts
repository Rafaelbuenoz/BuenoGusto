import { describe, expect, it } from 'vitest'
import { canonicalUnit, convertMeasurement, formatMeasurement, formatQuantity, scaleIngredientAmount } from '../src/lib/measurements'

describe('culinary measurements', () => {
  it('normalizes common Portuguese unit aliases', () => {
    expect(canonicalUnit('gramas')).toBe('g')
    expect(canonicalUnit('colheres de sopa')).toBe('colher de sopa')
    expect(canonicalUnit('xícaras')).toBe('xícara')
    expect(canonicalUnit('pacotes')).toBe('pacote')
  })

  it('converts only compatible mass and volume units', () => {
    expect(convertMeasurement(1, 'kg', 'g')).toBe(1000)
    expect(convertMeasurement(1.5, 'l', 'ml')).toBe(1500)
    expect(convertMeasurement(1, 'xícara', 'g')).toBeNull()
    expect(convertMeasurement(1, 'g', 'ml')).toBeNull()
  })

  it('formats common cooking fractions naturally', () => {
    expect(formatQuantity(0.5)).toBe('½')
    expect(formatQuantity(1.5)).toBe('1 ½')
    expect(formatMeasurement(2, 'colheres de sopa')).toBe('2 colheres de sopa')
    expect(formatMeasurement(1500, 'g')).toBe('1,5 kg')
  })

  it('scales quantities when servings change', () => {
    expect(scaleIngredientAmount(200, 4, 8)).toBe(400)
    expect(scaleIngredientAmount(3, 4, 2)).toBe(1.5)
  })
})
