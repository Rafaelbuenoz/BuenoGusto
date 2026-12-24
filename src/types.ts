export type Ingredient = { id: string; name: string; amount: number; unit: string; purchaseCount?: number; purchaseCountManual?: boolean }
export type CookRecord = { id: string; date: string; rating: number; notes: string; photo?: string }
export type Recipe = {
  id: string
  title: string
  category: 'Doces' | 'Salgados' | 'Bebidas'
  description: string
  image?: string
  prepMinutes: number
  cookMinutes: number
  servings: number
  difficulty: 'Fácil' | 'Médio' | 'Avançado'
  ingredients: Ingredient[]
  steps: string[]
  favorite: boolean
  createdAt: string
  cookHistory?: CookRecord[]
}
export type ShoppingList = { id: string; name: string; createdAt: string; recipeIds: string[] }
export type ShoppingItem = { id: string; listId?: string; name: string; amount: number; unit: string; checked: boolean; purchaseCount?: number; purchaseCountManual?: boolean }
export type IngredientPrice = { id: string; ingredientName: string; quantity: number; unit: string; totalPrice: number; store: string; purchasedAt: string }
