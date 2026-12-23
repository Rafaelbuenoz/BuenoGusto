import type { IngredientPrice, Recipe, ShoppingItem, ShoppingList } from '../types'

export type BackupData = {
  version: 3
  exportedAt?: string
  recipes: Recipe[]
  shopping: ShoppingItem[]
  shoppingLists: ShoppingList[]
  ingredientPrices: IngredientPrice[]
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function validateBackupData(value: unknown): BackupData {
  if (!isObject(value)) throw new Error('O arquivo não contém um backup válido.')
  if (typeof value.version === 'number' && value.version > 3) {
    throw new Error('Este backup foi criado por uma versão mais nova do Bueno Gusto.')
  }
  if (!Array.isArray(value.recipes) || !Array.isArray(value.shopping)) {
    throw new Error('O backup precisa conter receitas e lista de compras.')
  }

  const recipes = value.recipes as Recipe[]
  const shopping = value.shopping as ShoppingItem[]
  const shoppingLists = Array.isArray(value.shoppingLists) ? value.shoppingLists as ShoppingList[] : []
  const ingredientPrices = Array.isArray(value.ingredientPrices) ? value.ingredientPrices as IngredientPrice[] : []

  if (recipes.some(recipe => !isObject(recipe) || typeof recipe.id !== 'string' || typeof recipe.title !== 'string' || !Array.isArray(recipe.ingredients) || !Array.isArray(recipe.steps))) {
    throw new Error('Uma ou mais receitas estão incompletas no backup.')
  }
  if (shopping.some(item => !isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string' || typeof item.amount !== 'number' || typeof item.unit !== 'string')) {
    throw new Error('A lista de compras contém um item inválido.')
  }
  if (shoppingLists.some(list => !isObject(list) || typeof list.id !== 'string' || typeof list.name !== 'string')) {
    throw new Error('Uma ou mais listas de compras estão inválidas.')
  }
  if (ingredientPrices.some(entry => !isObject(entry) || typeof entry.id !== 'string' || typeof entry.ingredientName !== 'string' || typeof entry.quantity !== 'number' || typeof entry.totalPrice !== 'number')) {
    throw new Error('O histórico de preços contém um registro inválido.')
  }

  const needsDefaultList = shopping.some(item => !item.listId || !shoppingLists.some(list => list.id === item.listId))
  const lists = shoppingLists.length ? [...shoppingLists] : [{
    id: 'default-list',
    name: 'Minha lista',
    createdAt: new Date().toISOString(),
    recipeIds: []
  }]
  if (needsDefaultList && !lists.some(list => list.id === 'default-list')) lists.push({ id: 'default-list', name: 'Minha lista', createdAt: new Date().toISOString(), recipeIds: [] })
  return {
    version: 3,
    exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : undefined,
    recipes,
    shopping: shopping.map(item => ({ ...item, listId: item.listId || 'default-list' })),
    shoppingLists: lists,
    ingredientPrices
  }
}
