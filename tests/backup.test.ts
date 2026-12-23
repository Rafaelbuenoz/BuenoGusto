import { describe, expect, it } from 'vitest'
import { validateBackupData } from '../src/lib/backup'

const sampleRecipe = {
  id: 'recipe-1',
  title: 'Bolo simples',
  category: 'Doces',
  description: '',
  prepMinutes: 10,
  cookMinutes: 30,
  servings: 8,
  difficulty: 'Fácil',
  ingredients: [{ id: 'ingredient-1', name: 'Farinha', amount: 2, unit: 'xícaras' }],
  steps: ['Misture tudo.'],
  favorite: false,
  createdAt: '2026-12-23T10:00:00.000Z'
}

describe('validateBackupData', () => {
  it('accepts a complete backup and preserves its records', () => {
    const backup = validateBackupData({
      version: 3,
      recipes: [sampleRecipe],
      shopping: [{ id: 'item-1', listId: 'list-1', name: 'Farinha', amount: 1, unit: 'kg', checked: false }],
      shoppingLists: [{ id: 'list-1', name: 'Mercado', createdAt: '2026-12-23', recipeIds: ['recipe-1'] }],
      ingredientPrices: [{ id: 'price-1', ingredientName: 'Farinha', quantity: 1, unit: 'kg', totalPrice: 8, store: '', purchasedAt: '2026-12-23' }]
    })
    expect(backup.recipes).toHaveLength(1)
    expect(backup.shoppingLists[0].name).toBe('Mercado')
    expect(backup.ingredientPrices[0].totalPrice).toBe(8)
  })

  it('migrates older backups that do not contain lists or prices', () => {
    const backup = validateBackupData({
      version: 1,
      recipes: [sampleRecipe],
      shopping: [{ id: 'item-1', name: 'Leite', amount: 1, unit: 'L', checked: false }]
    })
    expect(backup.shoppingLists[0].id).toBe('default-list')
    expect(backup.shopping[0].listId).toBe('default-list')
    expect(backup.ingredientPrices).toEqual([])
  })

  it('rejects incomplete recipe records', () => {
    expect(() => validateBackupData({ recipes: [{ id: 'broken' }], shopping: [] })).toThrow('receitas estão incompletas')
  })

  it('rejects backups from a future version', () => {
    expect(() => validateBackupData({ version: 99, recipes: [], shopping: [] })).toThrow('versão mais nova')
  })
})
