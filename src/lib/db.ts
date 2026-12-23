import type { Recipe, ShoppingItem } from '../types'
import { pavê } from '../data/recipes'

const DB_NAME = 'bueno-gusto'
const DB_VERSION = 2

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = event => {
      const db = request.result
      const tx = request.transaction!
      if (!db.objectStoreNames.contains('recipes')) db.createObjectStore('recipes', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('shopping')) db.createObjectStore('shopping', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
      if (event.oldVersion === 0) {
        tx.objectStore('recipes').put(pavê)
        tx.objectStore('meta').put({ key: 'initialized', value: true })
      } else if (event.oldVersion < 2) {
        tx.objectStore('meta').put({ key: 'initialized', value: true })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function store<T>(name: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode)
    const request = action(tx.objectStore(name))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    tx.oncomplete = () => db.close()
    tx.onerror = () => reject(tx.error)
  })
}

export async function getRecipes(): Promise<Recipe[]> {
  return store<Recipe[]>('recipes', 'readonly', s => s.getAll())
}
export const saveRecipe = (recipe: Recipe) => store<IDBValidKey>('recipes', 'readwrite', s => s.put(recipe))
export const deleteRecipe = (id: string) => store<undefined>('recipes', 'readwrite', s => s.delete(id))
export const getShopping = () => store<ShoppingItem[]>('shopping', 'readonly', s => s.getAll())
export const saveShopping = (item: ShoppingItem) => store<IDBValidKey>('shopping', 'readwrite', s => s.put(item))
export const clearShopping = () => store<undefined>('shopping', 'readwrite', s => s.clear())
