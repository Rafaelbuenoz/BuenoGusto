export type Ingredient = { id: string; name: string; amount: number; unit: string }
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
export type ShoppingItem = { id: string; name: string; amount: number; unit: string; checked: boolean }