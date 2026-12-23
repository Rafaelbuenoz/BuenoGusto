import type { Recipe, ShoppingItem, ShoppingList, IngredientPrice } from '../types'
import { pavê } from '../data/recipes'
import type { BackupData } from './backup'

const DB_NAME = 'bueno-gusto'
const DB_VERSION = 4

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Este navegador não oferece armazenamento local compatível.'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = event => {
      const db = request.result
      const tx = request.transaction!
      if (!db.objectStoreNames.contains('recipes')) db.createObjectStore('recipes', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('shopping')) db.createObjectStore('shopping', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('shoppingLists')) db.createObjectStore('shoppingLists', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('ingredientPrices')) db.createObjectStore('ingredientPrices', { keyPath: 'id' })
      if (event.oldVersion < 3) {
        tx.objectStore('shoppingLists').put({ id: 'default-list', name: 'Minha lista', createdAt: new Date().toISOString(), recipeIds: [] })
        const cursorRequest = tx.objectStore('shopping').openCursor()
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result
          if (cursor) {
            const item = cursor.value
            if (!item.listId) { item.listId = 'default-list'; cursor.update(item) }
            cursor.continue()
          }
        }
      }
      if (event.oldVersion === 0) {
        tx.objectStore('recipes').put(pavê)
        tx.objectStore('meta').put({ key: 'initialized', value: true })
      } else if (event.oldVersion < 2) {
        tx.objectStore('meta').put({ key: 'initialized', value: true })
      }
    }
    request.onblocked = () => reject(new Error('Feche outras abas do Bueno Gusto para concluir a atualização do armazenamento.'))
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o caderno local.'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

async function store<T>(name: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    let result: T
    let settled = false
    const finishError = (error: DOMException | null) => {
      if (settled) return
      settled = true
      db.close()
      reject(error || new Error('Falha ao acessar os dados locais.'))
    }
    let tx: IDBTransaction
    try {
      tx = db.transaction(name, mode)
      const request = action(tx.objectStore(name))
      request.onsuccess = () => { result = request.result }
      request.onerror = () => finishError(request.error)
      tx.oncomplete = () => {
        if (settled) return
        settled = true
        db.close()
        resolve(result!)
      }
      tx.onabort = () => finishError(tx.error)
      tx.onerror = () => finishError(tx.error)
    } catch (error) {
      db.close()
      reject(error)
    }
  })
}

export async function getRecipes(): Promise<Recipe[]> {
  const recipes = await store<Recipe[]>('recipes', 'readonly', s => s.getAll())
  // Keep the canonical photo on the built-in pavê recipe, including older local copies
  // that may have an empty, broken, or outdated image URL.
  const updated = recipes.map(recipe => {
    const isBuiltInPave = recipe.id === pavê.id || recipe.title.trim().toLocaleLowerCase('pt-BR') === pavê.title.toLocaleLowerCase('pt-BR')
    return isBuiltInPave && recipe.image !== pavê.image ? { ...recipe, image: pavê.image } : recipe
  })
  const changed = updated.filter((recipe, index) => recipe.image !== recipes[index]?.image)
  for (const recipe of changed) await store<IDBValidKey>('recipes', 'readwrite', s => s.put(recipe))
  return updated
}
export const saveRecipe = (recipe: Recipe) => store<IDBValidKey>('recipes', 'readwrite', s => s.put(recipe))
export const deleteRecipe = (id: string) => store<undefined>('recipes', 'readwrite', s => s.delete(id))
export const getShopping = () => store<ShoppingItem[]>('shopping', 'readonly', s => s.getAll())
export const saveShopping = (item: ShoppingItem) => store<IDBValidKey>('shopping', 'readwrite', s => s.put(item))
export const clearShopping = () => store<undefined>('shopping', 'readwrite', s => s.clear())
export const deleteShoppingItem = (id: string) => store<undefined>('shopping', 'readwrite', s => s.delete(id))
export const getShoppingLists = () => store<ShoppingList[]>('shoppingLists', 'readonly', s => s.getAll())
export const saveShoppingList = (list: ShoppingList) => store<IDBValidKey>('shoppingLists', 'readwrite', s => s.put(list))
export const deleteShoppingList = (id: string) => store<undefined>('shoppingLists', 'readwrite', s => s.delete(id))
export const getIngredientPrices = () => store<IngredientPrice[]>('ingredientPrices', 'readonly', s => s.getAll())
export const saveIngredientPrice = (entry: IngredientPrice) => store<IDBValidKey>('ingredientPrices', 'readwrite', s => s.put(entry))
export const deleteIngredientPrice = (id: string) => store<undefined>('ingredientPrices', 'readwrite', s => s.delete(id))

export async function replaceAllData(data: BackupData): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const stores = ['recipes', 'shopping', 'shoppingLists', 'ingredientPrices']
    const tx = db.transaction(stores, 'readwrite')
    for (const name of stores) tx.objectStore(name).clear()
    for (const recipe of data.recipes) tx.objectStore('recipes').put(recipe)
    for (const item of data.shopping) tx.objectStore('shopping').put({ ...item, listId: item.listId || 'default-list' })
    for (const list of data.shoppingLists) tx.objectStore('shoppingLists').put(list)
    for (const entry of data.ingredientPrices) tx.objectStore('ingredientPrices').put(entry)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onabort = () => { db.close(); reject(tx.error || new Error('A restauração foi cancelada.')) }
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Não foi possível restaurar o backup.')) }
  })
}
