import { useEffect, useMemo, useState } from 'react'
import { BookOpen, ChefHat, Heart, Home, Search, ShoppingBasket, Settings, Plus, Clock3, Users, ArrowRight, Sparkles, X, Check, Trash2, Download, Upload, ChevronRight, Leaf, CookingPot, Play, Pause, RotateCcw, Camera, ArrowLeft, Timer, Wallet, ImagePlus, Pencil } from 'lucide-react'
import type { Recipe, ShoppingItem, ShoppingList, IngredientPrice } from './types'
import { getRecipes, saveRecipe, deleteRecipe, getShopping, saveShopping, getShoppingLists, saveShoppingList, deleteShoppingList, deleteShoppingItem, getIngredientPrices, saveIngredientPrice, deleteIngredientPrice, replaceAllData } from './lib/db'
import { validateBackupData } from './lib/backup'
import { canonicalUnit, formatMeasurement, scaleIngredientAmount } from './lib/measurements'

type AiMode = 'dish' | 'ingredients' | 'recipe-photo' | 'text'
type AiRecipeDraft = { title: string; category: Recipe['category']; description: string; prepMinutes: number; cookMinutes: number; servings: number; difficulty: Recipe['difficulty']; ingredients: { name: string; amount: number; unit: string }[]; steps: string[]; confidence: string; notes: string[] }

type Page = 'Início' | 'Receitas' | 'Lista de compras' | 'Custos' | 'Favoritos' | 'Configurações'
const nav: { label: Page; icon: typeof Home }[] = [
  { label: 'Início', icon: Home }, { label: 'Receitas', icon: BookOpen },
  { label: 'Lista de compras', icon: ShoppingBasket }, { label: 'Custos', icon: Wallet }, { label: 'Favoritos', icon: Heart },
  { label: 'Configurações', icon: Settings },
]

function packageInfo(name: string, amount: number, unit: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')
  const normalizedName = normalize(name)
  const rawUnit = normalize(canonicalUnit(unit))
  const normalizedUnit = rawUnit === 'pacotes' ? 'pacote' : rawUnit
  let quantity = amount
  let dimensionUnit = normalizedUnit
  if (normalizedUnit === 'kg') { quantity *= 1000; dimensionUnit = 'g' }
  if (normalizedUnit === 'l') { quantity *= 1000; dimensionUnit = 'ml' }
  const rules = [
    { match: /leite condensado/, unit: 'g', size: 395, label: 'lata' },
    { match: /creme de leite/, unit: 'g', size: 200, label: 'caixinha' },
    { match: /^leite$/, unit: 'ml', size: 1000, label: 'caixa' },
    { match: /chocolate/, unit: 'g', size: 150, label: 'barra' },
    { match: /biscoito champanhe/, unit: 'pacote', size: 1, label: 'pacote' },
  ]
  const rule = rules.find(candidate => candidate.match.test(normalizedName) && candidate.unit === dimensionUnit)
  return rule ? { size: rule.size, label: rule.label } : null
}
function initialPurchaseCount(item: Pick<ShoppingItem, 'name' | 'amount' | 'unit'>) {
  const pack = packageInfo(item.name, item.amount, item.unit)
  if (!pack) return Math.max(1, Math.ceil(item.amount))
  const normalizedUnit = canonicalUnit(item.unit)
  const quantity = normalizedUnit === 'kg' ? item.amount * 1000 : normalizedUnit === 'l' ? item.amount * 1000 : item.amount
  return Math.max(1, Math.ceil(quantity / pack.size))
}
function displayedPurchaseCount(item: Pick<ShoppingItem, 'name' | 'amount' | 'unit' | 'purchaseCount' | 'purchaseCountManual'>) {
  return item.purchaseCountManual && item.purchaseCount !== undefined
    ? Math.max(1, item.purchaseCount)
    : initialPurchaseCount(item)
}
function shoppingQuantityLabel(item: ShoppingItem) {
  const pack = packageInfo(item.name, item.amount, item.unit)
  if (!pack) return { main: item.name, detail: formatMeasurement(item.amount, item.unit) }

  const count = displayedPurchaseCount(item)
  const unit = canonicalUnit(item.unit)
  const packageAmount = count * pack.size
  const displayedAmount = unit === 'kg' ? packageAmount / 1000
    : unit === 'l' ? packageAmount / 1000
    : packageAmount
  return { main: item.name, detail: formatMeasurement(displayedAmount, unit) }
}
function purchaseUnitLabel(item: ShoppingItem) {
  const pack = packageInfo(item.name, item.amount, item.unit)
  if (pack) return pack.label
  return canonicalUnit(item.unit)
}

function normalizeCostName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')
}
function costUnitInfo(value: string) {
  const unit = normalizeCostName(canonicalUnit(value))
  const units: Record<string, { dimension: string; factor: number }> = {
    g: { dimension: 'mass', factor: 1 }, gr: { dimension: 'mass', factor: 1 }, grama: { dimension: 'mass', factor: 1 }, gramas: { dimension: 'mass', factor: 1 },
    kg: { dimension: 'mass', factor: 1000 }, quilo: { dimension: 'mass', factor: 1000 }, quilos: { dimension: 'mass', factor: 1000 }, mg: { dimension: 'mass', factor: 0.001 },
    ml: { dimension: 'volume', factor: 1 }, mililitro: { dimension: 'volume', factor: 1 }, mililitros: { dimension: 'volume', factor: 1 },
    l: { dimension: 'volume', factor: 1000 }, litro: { dimension: 'volume', factor: 1000 }, litros: { dimension: 'volume', factor: 1000 },
    un: { dimension: 'count', factor: 1 }, unidade: { dimension: 'count', factor: 1 }, unidades: { dimension: 'count', factor: 1 }
  }
  return units[unit] || { dimension: 'custom:' + unit, factor: 1 }
}
function ingredientCost(ingredient: { name: string; amount: number; unit: string }, prices: IngredientPrice[]) {
  const targetUnit = costUnitInfo(ingredient.unit)
  const match = prices.filter(entry => normalizeCostName(entry.ingredientName) === normalizeCostName(ingredient.name) && entry.quantity > 0 && entry.totalPrice >= 0)
    .filter(entry => costUnitInfo(entry.unit).dimension === targetUnit.dimension)
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))[0]
  if (!match) return null
  const priceUnit = costUnitInfo(match.unit)
  return ingredient.amount * targetUnit.factor / priceUnit.factor * (match.totalPrice / match.quantity)
}
function recipeCost(recipe: Recipe, prices: IngredientPrice[]) {
  const values = recipe.ingredients.map(ingredient => ingredientCost(ingredient, prices))
  const known = values.filter((value): value is number => value !== null)
  return { total: known.reduce((sum, value) => sum + value, 0), known: known.length, totalIngredients: values.length, missing: recipe.ingredients.filter((_, index) => values[index] === null) }
}

function App() {
  const [page, setPage] = useState<Page>(() => { const view = new URLSearchParams(window.location.search).get('view'); return view === 'recipes' ? 'Receitas' : view === 'shopping' ? 'Lista de compras' : 'Início' })
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [shopping, setShopping] = useState<ShoppingItem[]>([])
  const [ingredientPrices, setIngredientPrices] = useState<IngredientPrice[]>([])
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null)
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([])
  const [activeShoppingList, setActiveShoppingList] = useState('default-list')
  const [selectedShoppingRecipes, setSelectedShoppingRecipes] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Recipe | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | Recipe['category']>('Todas')
  const [toast, setToast] = useState('')
  const [servings, setServings] = useState(12)
  const [cookingRecipe, setCookingRecipe] = useState<Recipe | null>(null)
  const [cookStep, setCookStep] = useState(0)
  const [checkedIngredients, setCheckedIngredients] = useState<string[]>([])
  const [timerInput, setTimerInput] = useState(5)
  const [timerSeconds, setTimerSeconds] = useState(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const [showCookFinish, setShowCookFinish] = useState(false)
  const [cookRating, setCookRating] = useState(5)
  const [cookNotes, setCookNotes] = useState('')
  const [cookPhoto, setCookPhoto] = useState<string | undefined>()
  const [showAi, setShowAi] = useState(false)
  const [aiMode, setAiMode] = useState<AiMode>('dish')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiImage, setAiImage] = useState<string | undefined>()
  const [aiFileName, setAiFileName] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')
  const [aiDraft, setAiDraft] = useState<AiRecipeDraft | null>(null)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [canInstall, setCanInstall] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [persistentStorage, setPersistentStorage] = useState<boolean | null>(null)

  useEffect(() => {
    if (navigator.storage?.persist) navigator.storage.persist().then(setPersistentStorage).catch(() => setPersistentStorage(false))
    getRecipes().then(setRecipes)
    getShopping().then(setShopping)
    getIngredientPrices().then(setIngredientPrices)
    getShoppingLists().then(lists => { setShoppingLists(lists); if (lists.length) setActiveShoppingList(lists[0].id) })
  }, [])

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }

  useEffect(() => {
    const online = () => setIsOnline(true)
    const offline = () => setIsOnline(false)
    const installAvailable = () => setCanInstall(true)
    const installComplete = () => setCanInstall(false)
    const updateAvailable = () => setUpdateReady(true)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    window.addEventListener('bg:install-available', installAvailable)
    window.addEventListener('bg:install-complete', installComplete)
    window.addEventListener('bg:update-ready', updateAvailable)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
      window.removeEventListener('bg:install-available', installAvailable)
      window.removeEventListener('bg:install-complete', installComplete)
      window.removeEventListener('bg:update-ready', updateAvailable)
    }
  }, [])

  const installApp = () => window.dispatchEvent(new Event('bg:install'))
  const applyAppUpdate = () => window.dispatchEvent(new Event('bg:apply-update'))


  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => setTimerSeconds(value => {
      if (value <= 1) { window.clearInterval(id); setTimerRunning(false); notify('Timer finalizado!'); return 0 }
      return value - 1
    }), 1000)
    return () => window.clearInterval(id)
  }, [timerRunning])

  useEffect(() => {
    if (!cookingRecipe) return
    let lock: { release: () => Promise<void> } | undefined
    const request = async () => {
      try {
        const api = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }
        if (api.wakeLock) lock = await api.wakeLock.request('screen')
      } catch { /* Wake Lock is optional and browser-controlled. */ }
    }
    request()
    return () => { lock?.release().catch(() => undefined) }
  }, [cookingRecipe])

  const startCooking = (recipe: Recipe) => {
    setCookingRecipe(recipe); setCookStep(0); setCheckedIngredients([]); setTimerSeconds(0); setTimerRunning(false)
    setCookRating(5); setCookNotes(''); setCookPhoto(undefined); setShowCookFinish(false); setSelected(null)
  }
  const finishCooking = async () => {
    if (!cookingRecipe) return
    const record = { id: crypto.randomUUID(), date: new Date().toISOString(), rating: cookRating, notes: cookNotes.trim(), photo: cookPhoto }
    const updated = { ...cookingRecipe, cookHistory: [...(cookingRecipe.cookHistory || []), record] }
    await saveRecipe(updated)
    setRecipes(await getRecipes())
    setCookingRecipe(null); setShowCookFinish(false); setTimerRunning(false); setTimerSeconds(0)
    notify('Preparo registrado no seu caderno!')
  }
  const readCookPhoto = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setCookPhoto(String(reader.result))
    reader.readAsDataURL(file)
  }
  const updateRecipe = async (recipe: Recipe) => {
    await saveRecipe(recipe)
    setRecipes(await getRecipes())
  }
  const toggleFavorite = (recipe: Recipe) => updateRecipe({ ...recipe, favorite: !recipe.favorite })
  const filtered = useMemo(() => recipes
    .filter(r => page !== 'Favoritos' || r.favorite)
    .filter(r => categoryFilter === 'Todas' || r.category === categoryFilter)
    .filter(r => r.title.toLowerCase().includes(query.trim().toLowerCase()) || r.ingredients.some(i => i.name.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [recipes, query, page, categoryFilter])

  const addRecipesToShopping = async (sourceRecipes: Recipe[], scaleToSelectedServings = false) => {
    const existing = [...shopping]
    const targetList = activeShoppingList || shoppingLists[0]?.id || 'default-list'
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')
    sourceRecipes.forEach(recipe => recipe.ingredients.forEach(ingredient => {
      const amount = scaleIngredientAmount(ingredient.amount, recipe.servings, scaleToSelectedServings ? servings : recipe.servings)
      const newItemBase = { name: ingredient.name, amount, unit: ingredient.unit }
      const servingFactor = scaleToSelectedServings ? servings / recipe.servings : 1
      const packageCount = ingredient.purchaseCountManual && ingredient.purchaseCount !== undefined
        ? Math.max(1, Math.ceil(ingredient.purchaseCount * servingFactor))
        : initialPurchaseCount(newItemBase)
      const found = existing.find(item => (item.listId || 'default-list') === targetList && normalize(item.name) === normalize(ingredient.name) && normalize(item.unit) === normalize(ingredient.unit))
      if (found) {
        found.amount += amount
        found.purchaseCount = found.purchaseCountManual
          ? (found.purchaseCount ?? displayedPurchaseCount(found)) + packageCount
          : initialPurchaseCount(found)
        found.checked = false
      } else {
        const newItem: ShoppingItem = { id: crypto.randomUUID(), listId: targetList, ...newItemBase, checked: false, purchaseCount: packageCount, purchaseCountManual: ingredient.purchaseCountManual === true }
        existing.push(newItem)
      }
    }))
    for (const item of existing) await saveShopping(item)
    const list = shoppingLists.find(item => item.id === targetList)
    if (list) await saveShoppingList({ ...list, recipeIds: [...new Set([...list.recipeIds, ...sourceRecipes.map(r => r.id)])] })
    setShopping(existing); setShoppingLists(await getShoppingLists()); setSelectedShoppingRecipes([])
    notify(sourceRecipes.length > 1 ? 'Ingredientes consolidados na lista!' : 'Ingredientes adicionados à lista')
  }
  const addIngredients = async (recipe: Recipe) => addRecipesToShopping([recipe], true)
  const changePurchaseCount = async (item: ShoppingItem, delta: number) => {
    const current = displayedPurchaseCount(item)
    const next = Math.max(1, current + delta)
    const updated = { ...item, purchaseCount: next, purchaseCountManual: true }
    await saveShopping(updated)
    setShopping(items => items.map(entry => entry.id === item.id ? updated : entry))
  }
  const createShoppingList = async () => {
    const name = window.prompt('Nome da nova lista:')
    if (!name?.trim()) return
    const list: ShoppingList = { id: crypto.randomUUID(), name: name.trim(), createdAt: new Date().toISOString(), recipeIds: [] }
    await saveShoppingList(list); setShoppingLists(await getShoppingLists()); setActiveShoppingList(list.id); notify('Nova lista criada')
  }
  const removeShoppingList = async () => {
    if (shoppingLists.length <= 1) { notify('Mantenha pelo menos uma lista'); return }
    const target = shoppingLists.find(list => list.id === activeShoppingList)
    if (!target || !window.confirm('Excluir a lista "' + target.name + '" e seus itens?')) return
    const targetItems = shopping.filter(item => (item.listId || 'default-list') === target.id)
    for (const item of targetItems) await deleteShoppingItem(item.id)
    await deleteShoppingList(target.id)
    const lists = await getShoppingLists()
    setShopping(s => s.filter(item => (item.listId || 'default-list') !== target.id)); setShoppingLists(lists); setActiveShoppingList(lists[0].id); notify('Lista excluída')
  }

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ version: 3, exportedAt: new Date().toISOString(), recipes, shopping, shoppingLists, ingredientPrices }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'bueno-gusto-backup.json'; a.click(); URL.revokeObjectURL(url)
  }
  const importBackup = async (file?: File) => {
    if (!file) return
    try {
      const parsed = validateBackupData(JSON.parse(await file.text()))
      if (!window.confirm('Restaurar este backup vai substituir as receitas, listas e preços atuais deste dispositivo. Exporte um backup atual antes de continuar. Deseja prosseguir?')) return
      await replaceAllData(parsed)
      setIngredientPrices(await getIngredientPrices())
      setRecipes(await getRecipes())
      setShopping(await getShopping())
      setShoppingLists(await getShoppingLists())
      const restoredLists = await getShoppingLists()
      if (restoredLists.length) setActiveShoppingList(restoredLists[0].id)
      setSelected(null)
      notify('Backup restaurado com segurança')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Não foi possível restaurar esse arquivo')
    }
  }


  const addIngredientPrice = async (form: FormData) => {
    const ingredientName = String(form.get('ingredientName') || '').trim()
    const quantity = Number(form.get('quantity'))
    const unitPrice = Number(String(form.get('unitPrice') || '').replace(',', '.'))
    const totalPrice = quantity * unitPrice
    const unit = canonicalUnit(String(form.get('unit') || '').trim())
    if (!ingredientName || !unit || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      notify('Confira ingrediente, quantidade e preço'); return
    }
    const entry: IngredientPrice = { id: crypto.randomUUID(), ingredientName, quantity, unit, totalPrice, store: String(form.get('store') || '').trim(), purchasedAt: String(form.get('purchasedAt') || new Date().toISOString().slice(0, 10)) }
    await saveIngredientPrice(entry)
    setIngredientPrices(await getIngredientPrices())
    notify('Preço registrado no histórico')
  }
  const updateIngredientPrice = async (id: string, form: FormData) => {
    const current = ingredientPrices.find(entry => entry.id === id)
    if (!current) return
    const ingredientName = String(form.get('ingredientName') || '').trim()
    const quantity = Number(form.get('quantity'))
    const unitPrice = Number(String(form.get('unitPrice') || '').replace(',', '.'))
    const unit = canonicalUnit(String(form.get('unit') || '').trim())
    if (!ingredientName || !unit || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      notify('Confira ingrediente, quantidade e preço'); return
    }
    await saveIngredientPrice({
      ...current,
      ingredientName,
      quantity,
      unit,
      totalPrice: quantity * unitPrice,
      store: String(form.get('store') || '').trim(),
      purchasedAt: String(form.get('purchasedAt') || current.purchasedAt)
    })
    setIngredientPrices(await getIngredientPrices())
    setEditingPriceId(null)
    notify('Compra atualizada')
  }
  const removeIngredientPrice = async (id: string) => {
    await deleteIngredientPrice(id)
    setIngredientPrices(await getIngredientPrices())
    notify('Registro de preço removido')
  }
  const formatMoney = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })


  const readAiImage = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setAiError('Escolha um arquivo de imagem.'); return }
    if (file.size > 3 * 1024 * 1024) { setAiError('A imagem deve ter até 3 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => { setAiImage(String(reader.result)); setAiFileName(file.name); setAiError('') }
    reader.onerror = () => setAiError('Não foi possível ler essa imagem.')
    reader.readAsDataURL(file)
  }
  const runAiAnalysis = async () => {
    if (aiMode === 'text' && !aiPrompt.trim()) { setAiError('Cole o texto da receita ou descreva o prato.'); return }
    if (aiMode !== 'text' && !aiImage) { setAiError('Adicione uma foto para continuar.'); return }
    setAiBusy(true); setAiError(''); setAiDraft(null)
    try {
      const response = await fetch('/api/ai', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: aiMode, prompt: aiPrompt.trim(), image: aiImage })
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'A análise não foi concluída.')
      const draft = payload.recipe as AiRecipeDraft
      if (!draft?.title || !Array.isArray(draft.ingredients) || !Array.isArray(draft.steps)) throw new Error('A IA retornou uma receita incompleta. Tente outra foto ou descrição.')
      setAiDraft(draft)
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Falha ao conversar com a IA.')
    } finally { setAiBusy(false) }
  }
  const saveAiDraft = async () => {
    if (!aiDraft) return
    const recipe: Recipe = {
      id: crypto.randomUUID(), title: aiDraft.title.trim(), category: aiDraft.category,
      description: aiDraft.description || 'Receita criada com ajuda da IA.',
      prepMinutes: Math.max(0, Number(aiDraft.prepMinutes) || 0), cookMinutes: Math.max(0, Number(aiDraft.cookMinutes) || 0),
      servings: Math.max(1, Number(aiDraft.servings) || 1), difficulty: aiDraft.difficulty || 'Médio',
      ingredients: aiDraft.ingredients.filter(item => item.name.trim()).map(item => ({ id: crypto.randomUUID(), name: item.name.trim(), amount: Math.max(0.01, Number(item.amount) || 1), unit: canonicalUnit(item.unit || 'unidade') })),
      steps: aiDraft.steps.map(step => step.trim()).filter(Boolean), favorite: false, createdAt: new Date().toISOString(), cookHistory: []
    }
    if (!recipe.ingredients.length || !recipe.steps.length) { setAiError('A receita precisa ter ingredientes e etapas.'); return }
    await saveRecipe(recipe); setRecipes(await getRecipes()); setSelected(recipe); setServings(recipe.servings)
    setShowAi(false); setAiDraft(null); setAiImage(undefined); setAiPrompt(''); setPage('Receitas')
    notify('Receita criada após sua revisão!')
  }

  const addRecipe = async (form: FormData) => {
    const title = String(form.get('title') || '').trim()
    const ingredientsText = String(form.get('ingredients') || '')
    const stepsText = String(form.get('steps') || '')
    const ingredients = ingredientsText.split('\n').map(line => line.trim()).filter(Boolean).map((line, i) => {
      const [nameRaw, amountRaw, unitRaw] = line.split('|').map(x => x.trim())
      return { id: editingRecipe?.ingredients[i]?.id || crypto.randomUUID(), name: nameRaw || '', amount: Number(amountRaw) || 1, unit: canonicalUnit(unitRaw || 'unidade') }
    }).filter(item => item.name)
    const steps = stepsText.split('\n').map(step => step.trim()).filter(Boolean)
    if (!title) { notify('Informe o nome da receita'); return }
    if (!ingredients.length) { notify('Adicione pelo menos um ingrediente'); return }
    if (!steps.length) { notify('Adicione pelo menos uma etapa de preparo'); return }

    const recipe: Recipe = {
      id: editingRecipe?.id || crypto.randomUUID(),
      title,
      category: form.get('category') as Recipe['category'],
      description: String(form.get('description') || '').trim(),
      image: String(form.get('image') || '').trim() || undefined,
      prepMinutes: Math.max(0, Number(form.get('prep') || 0)),
      cookMinutes: Math.max(0, Number(form.get('cook') || 0)),
      servings: Math.max(1, Number(form.get('servings') || 1)),
      difficulty: form.get('difficulty') as Recipe['difficulty'],
      favorite: editingRecipe?.favorite || false,
      cookHistory: editingRecipe?.cookHistory || [],
      createdAt: editingRecipe?.createdAt || new Date().toISOString(),
      ingredients,
      steps,
    }
    await updateRecipe(recipe)
    setShowForm(false)
    setEditingRecipe(null)
    setSelected(recipe)
    setPage('Receitas')
    notify(editingRecipe ? 'Receita atualizada com sucesso' : 'Receita salva no seu caderno')
  }

  const startEditing = (recipe: Recipe) => {
    setEditingRecipe(recipe)
    setSelected(null)
    setShowForm(true)
  }

  const removeRecipe = async (recipe: Recipe) => {
    if (!window.confirm('Excluir "' + recipe.title + '" permanentemente?')) return
    await deleteRecipe(recipe.id)
    setRecipes(await getRecipes())
    setSelected(null)
    notify('Receita excluída')
  }

  const RecipeCard = ({ recipe, featured = false }: { recipe: Recipe; featured?: boolean }) => (
    <article className={featured ? 'recipe-card featured-card' : 'recipe-card'}>
      <button className="image-button" onClick={() => { setSelected(recipe); setServings(recipe.servings) }} aria-label={'Abrir ' + recipe.title}>
        <img
          src={recipe.image || 'https://assets.unileversolutions.com/recipes-v2/206185.jpg'}
          alt={recipe.title}
          onError={event => {
            const image = event.currentTarget
            if (image.dataset.fallbackTried) return
            image.dataset.fallbackTried = 'true'
            image.src = 'https://www.receiteria.com.br/wp-content/uploads/pave-de-chocolate-simples-1.jpg'
          }}
        />
        {featured && <span className="image-tag"><Sparkles size={13} /> Receita da casa</span>}
      </button>
      <div className="recipe-card-body">
        <div className="card-meta"><span>{recipe.category}</span><span><Clock3 size={13} /> {recipe.prepMinutes + recipe.cookMinutes} min</span></div>
        <div className="card-title-row"><h3>{recipe.title}</h3><button className={'icon-button favorite ' + (recipe.favorite ? 'active' : '')} onClick={() => toggleFavorite(recipe)} aria-label="Favoritar"><Heart size={18} fill={recipe.favorite ? 'currentColor' : 'none'} /></button></div>
        <p>{recipe.description}</p>
        <button className="text-link" onClick={() => { setSelected(recipe); setServings(recipe.servings) }}>Ver receita <ArrowRight size={15} /></button>
      </div>
    </article>
  )

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><CookingPot size={22} /></div><div><strong>bueno gusto</strong><small>LA TUA CUCINA, LA TUA STORIA</small></div></div>
      <div className="sidebar-label">MENU</div>
      <nav>{nav.map(({ label, icon: Icon }) => <button key={label} className={'nav-item ' + (page === label ? 'selected' : '')} onClick={() => { setPage(label); setSelected(null) }}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Lista de compras' && shopping.length > 0 && <i>{shopping.filter(x => !x.checked).length}</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="leaf-stamp"><Leaf size={19} /></div><p>Feito para guardar<br />o sabor das boas histórias.</p><span>BUENO GUSTO · 2026</span></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="breadcrumb">CADERNO DIGITAL <ChevronRight size={13} /> <b>{page.toUpperCase()}</b></div><div className="topbar-actions"><button className="ai-launch-button" onClick={() => { setShowAi(true); setAiError(''); setAiDraft(null) }}><Sparkles size={16} /> Criar com IA</button><button className="add-button" onClick={() => { setEditingRecipe(null); setShowForm(true) }}><Plus size={17} /> Nova receita</button></div></header>
      <div className="app-status" role="status">
        {!isOnline && <span className="offline-status"><span/> Você está offline. Suas receitas e listas continuam disponíveis neste dispositivo.</span>}
        {isOnline && <span className="online-status"><span/> Dados salvos neste dispositivo</span>}
        <div>{canInstall && <button onClick={installApp}>Instalar aplicativo</button>}{updateReady && <button onClick={applyAppUpdate}>Atualizar Bueno Gusto</button>}</div>
      </div>
      {page === 'Início' && <div className="page-content">
        <section className="welcome"><div><span className="eyebrow"><span className="eyebrow-line" /> SEU CADERNO, SEU TEMPERO</span><h1>O prazer de cozinhar<br /><em>começa por aqui.</em></h1><p>Suas receitas favoritas, organizadas em um só lugar.</p></div><div className="welcome-art"><div className="art-circle"><ChefHat size={52} strokeWidth={1} /></div><span>feito com<br />carinho</span></div></section>
        <section className="quick-stats"><div><span>NO SEU CADERNO</span><strong>{recipes.length.toString().padStart(2, '0')}</strong><small>receitas guardadas</small></div><div><span>SEUS FAVORITOS</span><strong>{recipes.filter(r => r.favorite).length.toString().padStart(2, '0')}</strong><small>para repetir sempre</small></div><div><span>NA LISTA</span><strong>{shopping.filter(x => !x.checked).length.toString().padStart(2, '0')}</strong><small>itens para comprar</small></div></section>
        <section className="section-heading"><div><span className="eyebrow">UM BOM COMEÇO</span><h2>Da sua cozinha</h2></div><button className="text-link" onClick={() => setPage('Receitas')}>Ver todas <ArrowRight size={15} /></button></section>
        <div className="recipe-grid">{recipes.slice(0, 3).map(r => <RecipeCard key={r.id} recipe={r} featured={r.id === 'pave-classico'} />)}</div>
        <section className="quote-strip"><span>“</span><p>Cozinhar é transformar ingredientes simples em memórias que ficam.</p><small>BUENO GUSTO</small></section>
      </div>}

      {(page === 'Receitas' || page === 'Favoritos') && <div className="page-content">
        <section className="page-intro"><span className="eyebrow">SEU ACERVO PARTICULAR</span><h1>{page === 'Favoritos' ? 'Receitas queridas.' : 'Todas as receitas.'}</h1><p>Um lugar para cada sabor que merece ser lembrado.</p></section>
        <div className="search-row"><div className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por receita ou ingrediente..." /></div><span className="result-count">{filtered.length} receitas</span></div>
        <div className="category-filters">{(['Todas', 'Doces', 'Salgados', 'Bebidas'] as const).map(category => <button key={category} className={categoryFilter === category ? 'active' : ''} onClick={() => setCategoryFilter(category)}>{category}<small>{category === 'Todas' ? recipes.filter(r => page !== 'Favoritos' || r.favorite).length : recipes.filter(r => r.category === category && (page !== 'Favoritos' || r.favorite)).length}</small></button>)}</div>
        <div className="recipe-grid">{filtered.map(r => <RecipeCard key={r.id} recipe={r} />)}</div>
        {filtered.length === 0 && <div className="empty-state"><BookOpen size={30} /><h3>Nenhuma receita por aqui</h3><p>Experimente outra busca ou adicione uma nova receita.</p><button className="add-button" onClick={() => setShowForm(true)}><Plus size={16} /> Adicionar receita</button></div>}
      </div>}

      {page === 'Lista de compras' && <div className="page-content">
        <section className="page-intro"><span className="eyebrow">DO CADERNO PARA A SACOLA</span><h1>Lista de compras.</h1><p>Organize compras por ocasião e reúna ingredientes de várias receitas.</p></section>
        <div className="shopping-tools">
          <div className="shopping-list-picker"><label>Lista ativa<select value={activeShoppingList} onChange={e => setActiveShoppingList(e.target.value)}>{shoppingLists.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}</select></label><button className="subtle-button" onClick={createShoppingList}><Plus size={14} /> Nova lista</button><button className="subtle-button danger-button" onClick={removeShoppingList} disabled={shoppingLists.length <= 1}><Trash2 size={14} /> Excluir lista</button></div>
          <section className="recipe-picker"><div><h3>Adicionar receitas</h3><p>Selecione uma ou mais receitas. Ingredientes iguais e com a mesma unidade serão somados.</p></div><div className="recipe-picker-grid">{recipes.map(recipe => <label key={recipe.id} className="recipe-pick"><input type="checkbox" checked={selectedShoppingRecipes.includes(recipe.id)} onChange={e => setSelectedShoppingRecipes(ids => e.target.checked ? [...ids, recipe.id] : ids.filter(id => id !== recipe.id))} /><span>{recipe.title}</span><small>{recipe.ingredients.length} ingredientes</small></label>)}</div><button className="add-button" disabled={!selectedShoppingRecipes.length} onClick={() => addRecipesToShopping(recipes.filter(recipe => selectedShoppingRecipes.includes(recipe.id)))}><ShoppingBasket size={16} /> Adicionar selecionadas ({selectedShoppingRecipes.length})</button></section>
        </div>
        <div className="shopping-panel"><div className="shopping-head"><div><h2>{shoppingLists.find(list => list.id === activeShoppingList)?.name || 'Sua lista'}</h2><span>{shopping.filter(x => (x.listId || 'default-list') === activeShoppingList && x.checked).length} de {shopping.filter(x => (x.listId || 'default-list') === activeShoppingList).length} itens comprados</span></div><button className="subtle-button" onClick={async () => { const target = shopping.filter(x => (x.listId || 'default-list') === activeShoppingList); for (const item of target) await deleteShoppingItem(item.id); setShopping(s => s.filter(x => (x.listId || 'default-list') !== activeShoppingList)); notify('Lista limpa') }}><Trash2 size={15} /> Limpar lista</button></div>
          {shopping.filter(item => (item.listId || 'default-list') === activeShoppingList).length ? shopping.filter(item => (item.listId || 'default-list') === activeShoppingList).map(item => <div className={'shopping-item ' + (item.checked ? 'checked' : '')} key={item.id}><label className="shopping-item-check"><input type="checkbox" checked={item.checked} onChange={async e => { const next = { ...item, checked: e.target.checked }; await saveShopping(next); setShopping(s => s.map(x => x.id === item.id ? next : x)) }} /><span className="checkmark"><Check size={13} /></span><span className="shopping-name">{shoppingQuantityLabel(item).main}</span></label><small className="shopping-quantity">{shoppingQuantityLabel(item).detail}</small><div className="purchase-stepper"><button type="button" aria-label={'Diminuir ' + item.name} disabled={displayedPurchaseCount(item) <= 1} onClick={() => changePurchaseCount(item, -1)}>−</button><strong>{displayedPurchaseCount(item)}</strong><span>{purchaseUnitLabel(item)}{displayedPurchaseCount(item) > 1 ? 's' : ''}</span><button type="button" aria-label={'Aumentar ' + item.name} onClick={() => changePurchaseCount(item, 1)}>+</button></div></div>) : <div className="empty-state compact"><ShoppingBasket size={28} /><h3>Sua lista está vazia</h3><p>Selecione receitas acima para montar sua lista.</p></div>}
        </div>
      </div>}


      {page === 'Custos' && <div className="page-content">
        <section className="page-intro"><span className="eyebrow">CADA INGREDIENTE CONTA</span><h1>Custos da cozinha.</h1><p>Registre o que você paga e acompanhe o custo estimado das suas receitas.</p></section>
        <div className="cost-summary">
          <div><span>CUSTO GERAL</span><strong>{formatMoney(ingredientPrices.reduce((sum, entry) => sum + entry.totalPrice, 0))}</strong><small>soma de todas as compras registradas</small></div><div><span>INGREDIENTES COM PREÇO</span><strong>{new Set(ingredientPrices.map(entry => normalizeCostName(entry.ingredientName))).size}</strong><small>itens no histórico</small></div>
          <div><span>RECEITAS CADASTRADAS</span><strong>{recipes.length}</strong><small>no seu caderno</small></div>
          <div><span>REGISTROS DE PREÇO</span><strong>{ingredientPrices.length}</strong><small>compras registradas</small></div>
        </div>
        <section className="cost-entry-panel">
          <div className="cost-section-heading"><div><span className="eyebrow">NOVO REGISTRO</span><h2>Quanto você pagou?</h2><p>Informe quantas unidades comprou e o preço de cada uma. O total da compra será calculado automaticamente.</p></div></div>
          <form className="cost-form" onSubmit={e => { e.preventDefault(); addIngredientPrice(new FormData(e.currentTarget)); e.currentTarget.reset() }}>
            <label>Ingrediente<input name="ingredientName" list="cost-ingredient-options" required placeholder="Ex.: Chocolate ao leite" /><datalist id="cost-ingredient-options">{Array.from(new Set(recipes.flatMap(recipe => recipe.ingredients.map(item => item.name)))).map(name => <option key={name} value={name} />)}</datalist></label>
            <div className="cost-form-row"><label>Quantidade comprada<input name="quantity" type="number" min="0.001" step="any" required placeholder="Ex.: 1" /></label><label>Unidade<input name="unit" required placeholder="Ex.: kg, g, L, ml, un, colher de sopa" /></label></div>
            <div className="cost-form-row"><label>Preço por unidade (R$)<input name="unitPrice" type="number" min="0" step="0.01" required placeholder="Ex.: 2.79" /></label><label>Data da compra<input name="purchasedAt" type="date" defaultValue={new Date().toISOString().slice(0,10)} /></label></div>
            <label>Mercado / fornecedor (opcional)<input name="store" placeholder="Ex.: Supermercado do bairro" /></label>
            <button className="add-button" type="submit"><Plus size={16} /> Registrar preço</button>
          </form>
        </section>
        <section className="cost-recipe-section"><div className="cost-section-heading"><div><span className="eyebrow">SEU RECEITUÁRIO</span><h2>Quanto custa preparar?</h2><p>O cálculo usa o preço mais recente de cada ingrediente compatível.</p></div></div>
          {recipes.length ? <div className="cost-recipe-grid">{recipes.map(recipe => { const cost = recipeCost(recipe, ingredientPrices); return <article className="cost-recipe-card" key={recipe.id}><div><span>{recipe.category}</span><h3>{recipe.title}</h3></div><strong>{cost.known ? formatMoney(cost.total) : 'Sem dados'}</strong><small>{cost.known ? formatMoney(cost.total / recipe.servings) + ' por porção' : 'Registre os preços dos ingredientes'}</small><div className="cost-coverage"><i style={{ width: (cost.totalIngredients ? cost.known / cost.totalIngredients * 100 : 0) + '%' }} /></div><small>{cost.known} de {cost.totalIngredients} ingredientes com preço</small>{cost.missing.length > 0 && <p>Faltando: {cost.missing.slice(0,3).map(item => item.name).join(', ')}{cost.missing.length > 3 ? '…' : ''}</p>}</article> })}</div> : <div className="empty-state"><BookOpen size={28} /><h3>Adicione uma receita primeiro</h3><p>Os custos aparecem aqui assim que você cadastrar suas receitas.</p></div>}
        </section>
        <section className="price-history-section"><div className="cost-section-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Histórico de preços</h2><p>Os registros mais recentes aparecem primeiro.</p></div></div>
          {ingredientPrices.length ? [...ingredientPrices].sort((a,b) => b.purchasedAt.localeCompare(a.purchasedAt)).map(entry => <article className="price-history-item" key={entry.id}>{editingPriceId === entry.id ? <form className="cost-edit-form" onSubmit={e => { e.preventDefault(); updateIngredientPrice(entry.id, new FormData(e.currentTarget)) }}><label>Ingrediente<input name="ingredientName" defaultValue={entry.ingredientName} required /></label><div className="cost-form-row"><label>Quantidade<input name="quantity" type="number" min="0.001" step="any" defaultValue={entry.quantity} required /></label><label>Unidade<input name="unit" defaultValue={entry.unit} required /></label></div><div className="cost-form-row"><label>Preço por unidade (R$)<input name="unitPrice" type="number" min="0" step="0.01" defaultValue={(entry.totalPrice / entry.quantity).toFixed(2)} required /></label><label>Data<input name="purchasedAt" type="date" defaultValue={entry.purchasedAt} /></label></div><label>Mercado / fornecedor<input name="store" defaultValue={entry.store} /></label><div className="cost-edit-actions"><button className="add-button" type="submit"><Check size={15} /> Salvar</button><button className="secondary-button" type="button" onClick={() => setEditingPriceId(null)}>Cancelar</button></div></form> : <><div className="price-history-info"><b>{entry.ingredientName}</b><small>{entry.quantity} {entry.unit} <span>·</span> {new Date(entry.purchasedAt + 'T12:00:00').toLocaleDateString('pt-BR')}{entry.store && <><span>·</span> {entry.store}</>}</small></div><div className="price-history-values"><strong>{formatMoney(entry.totalPrice)}</strong><small>{formatMoney(entry.totalPrice / entry.quantity)} por {entry.unit}</small></div><div className="price-history-actions"><button className="icon-button" onClick={() => setEditingPriceId(entry.id)} aria-label="Editar compra"><Pencil size={15} /></button><button className="icon-button danger-button" onClick={() => removeIngredientPrice(entry.id)} aria-label="Excluir registro"><Trash2 size={15} /></button></div></>}</article>) : <div className="empty-state compact"><Wallet size={28} /><h3>Nenhum preço registrado</h3><p>Adicione sua primeira compra para começar a calcular.</p></div>}
        </section>
        <p className="cost-disclaimer">Estimativas baseadas nos preços que você registra. Itens sem preço cadastrado ficam fora do total até serem informados. Unidades de massa e volume são convertidas entre si apenas dentro da mesma dimensão. Medidas caseiras não são convertidas para gramas sem densidade específica do ingrediente.</p>
      </div>}

      {page === 'Configurações' && <div className="page-content">
        <section className="page-intro"><span className="eyebrow">CUIDE DO SEU CADERNO</span><h1>Seu espaço.</h1><p>Suas receitas ficam neste dispositivo. O app pode abrir offline depois da primeira visita. Faça backups para manter tudo seguro.</p></section>
        <div className="settings-panel"><div className="settings-icon"><CookingPot /></div><div><h3>Aplicativo e acesso offline</h3><p>Instale o Bueno Gusto na tela inicial ou no computador. Depois da primeira abertura online, as telas e seus dados locais ficam disponíveis sem conexão. Recursos de IA precisam de internet.</p><small className="settings-hint">Proteção de armazenamento: {persistentStorage === null ? 'verificando disponibilidade...' : persistentStorage ? 'solicitada e concedida pelo navegador' : 'não concedida ou não suportada pelo navegador'}.</small>{canInstall ? <button className="add-button" onClick={installApp}>Instalar Bueno Gusto</button> : <small className="settings-hint">Se o navegador oferecer instalação, o botão aparecerá no topo.</small>}</div></div>
        <div className="settings-panel"><div className="settings-icon"><Download /></div><div><h3>Backup das suas receitas</h3><p>Exporte receitas, listas de compras e histórico de preços em um arquivo JSON. Guarde-o em um lugar seguro. A restauração substitui os dados atuais deste dispositivo.</p><button className="add-button" onClick={exportBackup}><Download size={16} /> Exportar backup</button></div></div>
        <div className="settings-panel"><div className="settings-icon"><Upload /></div><div><h3>Restaurar um backup</h3><p>Restaure receitas, listas de compras e histórico de preços de um backup Bueno Gusto.</p><label className="subtle-button upload-label"><Upload size={15} /> Escolher arquivo<input type="file" accept="application/json,.json" onChange={e => importBackup(e.target.files?.[0])} hidden /></label></div></div>
        <div className="privacy-note"><Leaf size={18} /><span><b>Privacidade em primeiro lugar.</b> Não existe conta ou sincronização em nuvem nesta versão. Receitas, listas e preços ficam no armazenamento local do navegador. O cache offline não substitui backups.</span></div>
      </div>}
    </main>

    <footer className="mobile-nav">{nav.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => setPage(label)}><Icon size={19} /><small>{label === 'Lista de compras' ? 'Compras' : label}</small></button>)}</footer>

    {selected && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null) }}><div className="recipe-modal"><button className="modal-close" onClick={() => setSelected(null)}><X /></button><img className="modal-image" src={selected.image} alt="" /><div className="modal-content"><span className="eyebrow">{selected.category} · {selected.difficulty}</span><h2>{selected.title}</h2><p>{selected.description}</p><div className="recipe-facts"><span><Clock3 size={15} /> {selected.prepMinutes + selected.cookMinutes} min</span><span><Users size={15} /> {servings} porções</span></div><div className="servings-control"><b>Porções</b><div><button onClick={() => setServings(s => Math.max(1, s - 1))}>−</button><strong>{servings}</strong><button onClick={() => setServings(s => s + 1)}>+</button></div></div><button className="add-button full-button" onClick={() => addIngredients(selected)}><ShoppingBasket size={17} /> Adicionar ingredientes à lista</button><button className="add-button full-button cooking-start" onClick={() => startCooking(selected)}><ChefHat size={17} /> Começar a cozinhar</button><div className="recipe-management"><button className="subtle-button" onClick={() => startEditing(selected)}><Settings size={15} /> Editar receita</button><button className="subtle-button danger-button" onClick={() => removeRecipe(selected)}><Trash2 size={15} /> Excluir</button></div><h3>Ingredientes</h3><ul className="ingredient-list recipe-ingredient-list">{selected.ingredients.map(i => {
  const packageAvailable = packageInfo(i.name, i.amount, i.unit) !== null
  const scaledAmount = scaleIngredientAmount(i.amount, selected.servings, servings)
  const packageCount = displayedPurchaseCount({ ...i, amount: scaledAmount })
  return <li key={i.id} className={packageAvailable ? 'recipe-ingredient-packaged' : ''}>
    <span className="recipe-ingredient-name">{i.name}</span>
    <b className="recipe-ingredient-measure">{formatMeasurement(scaledAmount, i.unit)}</b>
    {packageAvailable && <div className="recipe-package-control" aria-label={'Quantidade de embalagens para ' + i.name}>
      <small>Embalagens para a receita</small>
      <div className="recipe-package-stepper">
        <button type="button" aria-label={'Diminuir embalagens de ' + i.name} disabled={packageCount <= 1} onClick={async () => {
          const updated = { ...selected, ingredients: selected.ingredients.map(item => item.id === i.id ? { ...item, purchaseCount: Math.max(1, packageCount - 1), purchaseCountManual: true } : item) }
          setSelected(updated); await updateRecipe(updated)
        }}>−</button>
        <strong>{packageCount}</strong>
        <span>{packageInfo(i.name, i.amount, i.unit)?.label}{packageCount > 1 ? 's' : ''}</span>
        <button type="button" aria-label={'Aumentar embalagens de ' + i.name} onClick={async () => {
          const updated = { ...selected, ingredients: selected.ingredients.map(item => item.id === i.id ? { ...item, purchaseCount: packageCount + 1, purchaseCountManual: true } : item) }
          setSelected(updated); await updateRecipe(updated)
        }}>+</button>
      </div>
    </div>}
  </li>
})}</ul><section className="recipe-cost-inline"><div className="cost-section-heading"><div><span className="eyebrow">CUSTO ESTIMADO</span><h3>Quanto custa esta receita?</h3></div><button className="text-link" onClick={() => { setSelected(null); setPage('Custos') }}>Gerenciar preços <ArrowRight size={14} /></button></div>{(() => { const cost = recipeCost(selected, ingredientPrices); return <><div className="recipe-cost-values"><strong>{cost.known ? formatMoney(cost.total * servings / selected.servings) : 'Ainda sem dados'}</strong><span>{cost.known ? formatMoney(cost.total / selected.servings) + ' por porção' : 'Registre os preços dos ingredientes na área Custos.'}</span></div><small>{cost.known} de {cost.totalIngredients} ingredientes precificados</small></> })()}</section><h3>Modo de preparo</h3><ol className="steps-list">{selected.steps.map((s, i) => <li key={i}><span>{String(i + 1).padStart(2, '0')}</span>{s}</li>)}</ol>{selected.cookHistory?.length ? <section className="cook-history"><h3>Histórico de preparos</h3>{[...selected.cookHistory].reverse().map(record => <article className="cook-history-entry" key={record.id}><div><b>{new Date(record.date).toLocaleDateString('pt-BR')}</b><span>{'★'.repeat(record.rating)}{'☆'.repeat(5 - record.rating)}</span></div>{record.photo && <img src={record.photo} alt="Prato preparado" />}{record.notes && <p>{record.notes}</p>}</article>)}</section> : null}</div></div></div>}


    {showAi && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !aiBusy) setShowAi(false) }}><section className="ai-modal">
      <div className="form-head"><div><span className="eyebrow">COZINHA INTELIGENTE</span><h2>Uma ideia vira receita.</h2><p>Envie uma foto ou texto. A IA prepara um rascunho para você revisar.</p></div><button className="modal-close" onClick={() => setShowAi(false)} disabled={aiBusy}><X /></button></div>
      {!aiDraft ? <>
        <div className="ai-mode-grid">
          <button className={aiMode === 'dish' ? 'active' : ''} onClick={() => { setAiMode('dish'); setAiError('') }}><ImagePlus size={18}/><b>Foto de um prato</b><small>Identificar e sugerir como preparar</small></button>
          <button className={aiMode === 'ingredients' ? 'active' : ''} onClick={() => { setAiMode('ingredients'); setAiError('') }}><Leaf size={18}/><b>Meus ingredientes</b><small>Ideias com o que tenho em casa</small></button>
          <button className={aiMode === 'recipe-photo' ? 'active' : ''} onClick={() => { setAiMode('recipe-photo'); setAiError('') }}><BookOpen size={18}/><b>Foto de uma receita</b><small>Ler texto impresso ou manuscrito</small></button>
          <button className={aiMode === 'text' ? 'active' : ''} onClick={() => { setAiMode('text'); setAiError('') }}><Sparkles size={18}/><b>Texto livre</b><small>Organizar uma receita ou ideia</small></button>
        </div>
        {aiMode !== 'text' && <label className="ai-upload"><ImagePlus size={22}/><b>{aiFileName || 'Escolher imagem'}</b><small>JPG, PNG ou WEBP · até 3 MB</small><input type="file" accept="image/*" capture="environment" onChange={e => readAiImage(e.target.files?.[0])}/></label>}
        {aiImage && aiMode !== 'text' && <div className="ai-image-preview"><img src={aiImage} alt="Imagem selecionada para análise"/><button className="subtle-button" onClick={() => { setAiImage(undefined); setAiFileName('') }}><X size={14}/> Remover foto</button></div>}
        <label className="ai-prompt-label">{aiMode === 'text' ? 'Cole a receita, ingredientes ou descreva sua ideia' : 'Algum detalhe extra? (opcional)'}<textarea value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} rows={4} placeholder={aiMode === 'ingredients' ? 'Ex.: também tenho arroz, ovos e queijo. Quero algo rápido.' : aiMode === 'recipe-photo' ? 'Ex.: a receita está escrita à mão no caderno.' : aiMode === 'dish' ? 'Ex.: quero uma versão simples, sem forno.' : 'Cole aqui os ingredientes e o modo de preparo...'} /></label>
        <p className="ai-privacy-note">A imagem ou texto será enviado ao serviço de IA configurado no servidor para análise. Nada será salvo no seu caderno até você aprovar.</p>
        {aiError && <p className="ai-error">{aiError}</p>}
        <button className="add-button full-button" disabled={aiBusy} onClick={runAiAnalysis}>{aiBusy ? <><span className="ai-spinner"/> Analisando...</> : <><Sparkles size={16}/> Analisar e montar receita</>}</button>
      </> : <>
        <div className="ai-review-banner"><Sparkles size={17}/><span>Rascunho gerado. Confira os detalhes e ajuste o que precisar antes de salvar.</span></div>
        <div className="ai-review-form">
          <label>Nome da receita<input value={aiDraft.title} onChange={e => setAiDraft(d => d ? {...d,title:e.target.value} : d)}/></label>
          <div className="form-two"><label>Categoria<select value={aiDraft.category} onChange={e => setAiDraft(d => d ? {...d,category:e.target.value as Recipe['category']} : d)}><option>Doces</option><option>Salgados</option><option>Bebidas</option></select></label><label>Porções<input type="number" min="1" value={aiDraft.servings} onChange={e => setAiDraft(d => d ? {...d,servings:Number(e.target.value)} : d)}/></label></div>
          <label>Descrição<textarea rows={2} value={aiDraft.description} onChange={e => setAiDraft(d => d ? {...d,description:e.target.value} : d)}/></label>
          <div className="form-two"><label>Preparo (min)<input type="number" min="0" value={aiDraft.prepMinutes} onChange={e => setAiDraft(d => d ? {...d,prepMinutes:Number(e.target.value)} : d)}/></label><label>Cozimento (min)<input type="number" min="0" value={aiDraft.cookMinutes} onChange={e => setAiDraft(d => d ? {...d,cookMinutes:Number(e.target.value)} : d)}/></label></div>
          <label>Ingredientes <small>Um por linha: ingrediente | quantidade | unidade. Ex.: Farinha | 250 | g</small><textarea rows={6} value={aiDraft.ingredients.map(i => [i.name,i.amount,i.unit].join(' | ')).join('\n')} onChange={e => setAiDraft(d => d ? {...d,ingredients:e.target.value.split('\n').filter(Boolean).map(line => {const [name,amount,unit] = line.split('|').map(x=>x.trim());return {name:name||'',amount:Number(amount)||1,unit:unit||'unidade'}})} : d)}/></label>
          <label>Modo de preparo <small>Uma etapa por linha</small><textarea rows={6} value={aiDraft.steps.join('\n')} onChange={e => setAiDraft(d => d ? {...d,steps:e.target.value.split('\n')} : d)}/></label>
          {aiDraft.notes?.length > 0 && <div className="ai-notes"><b>Observações da IA</b>{aiDraft.notes.map((note,i)=><p key={i}>• {note}</p>)}</div>}
          <p className="ai-confidence">Confiança estimada pela IA: {aiDraft.confidence || 'não informada'}. Quantidades e tempos são sugestões, não medições.</p>
        </div>
        {aiError && <p className="ai-error">{aiError}</p>}
        <div className="ai-review-actions"><button className="subtle-button" onClick={() => setAiDraft(null)}>Voltar</button><button className="add-button" onClick={saveAiDraft}><Check size={16}/> Aprovar e salvar receita</button></div>
      </>}
    </section></div>}

    {showForm && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowForm(false) }}><form className="form-modal" action={undefined} onSubmit={e => { e.preventDefault(); addRecipe(new FormData(e.currentTarget)) }}><div className="form-head"><div><span className="eyebrow">NOVO CAPÍTULO</span><h2>{editingRecipe ? 'Editar receita' : 'Adicionar receita'}</h2></div><button type="button" className="modal-close" onClick={() => setShowForm(false)}><X /></button></div><label>Nome da receita<input name="title" required defaultValue={editingRecipe?.title || ''} placeholder="Ex.: Bolo de cenoura" /></label><label>Categoria<select name="category" defaultValue={editingRecipe?.category || 'Doces'}><option>Doces</option><option>Salgados</option><option>Bebidas</option></select></label><label>Descrição<textarea name="description" defaultValue={editingRecipe?.description || ''} placeholder="Conte um pouquinho sobre ela..." /></label><label>Link de imagem (opcional)<input name="image" type="url" defaultValue={editingRecipe?.image || ''} placeholder="https://..." /></label><div className="form-two"><label>Preparo (min)<input name="prep" type="number" min="0" defaultValue={editingRecipe?.prepMinutes ?? 15} /></label><label>Cozimento (min)<input name="cook" type="number" min="0" defaultValue={editingRecipe?.cookMinutes ?? 0} /></label><label>Porções<input name="servings" type="number" min="1" defaultValue={editingRecipe?.servings ?? 4} /></label></div><label>Dificuldade<select name="difficulty" defaultValue={editingRecipe?.difficulty || 'Fácil'}><option>Fácil</option><option>Médio</option><option>Avançado</option></select></label><label>Ingredientes <small>Um por linha: nome | quantidade | unidade</small><textarea name="ingredients" rows={4} defaultValue={editingRecipe?.ingredients.map(i => [i.name, i.amount, i.unit].join(' | ')).join('\n') || ''} placeholder={'Farinha | 2 | xícara\nAçúcar | 150 | g\nLeite | 250 | ml\nOvos | 2 | unidade'} /></label><label>Modo de preparo <small>Uma etapa por linha</small><textarea name="steps" rows={4} defaultValue={editingRecipe?.steps.join('\n') || ''} placeholder={'Misture os ingredientes secos.\nAdicione os líquidos e mexa.'} /></label><button className="add-button full-button" type="submit"><Plus size={17} /> {editingRecipe ? 'Salvar alterações' : 'Salvar receita'}</button></form></div>}

    {cookingRecipe && <div className="cooking-screen">
      <header className="cooking-top"><button className="subtle-button" onClick={() => { setCookingRecipe(null); setTimerRunning(false) }}><ArrowLeft size={16} /> Sair do modo cozinha</button><span><ChefHat size={17} /> BUENO GUSTO · MODO COZINHA</span><small>{cookingRecipe.title}</small></header>
      <div className="cooking-layout">
        <section className="cooking-main">
          <div className="cook-progress"><span>ETAPA {cookStep + 1} DE {cookingRecipe.steps.length}</span><div><i style={{ width: ((cookStep + 1) / cookingRecipe.steps.length * 100) + '%' }} /></div></div>
          <span className="eyebrow">AGORA É COM VOCÊ</span>
          <h1>{cookingRecipe.title}</h1>
          <div className="cook-step-number">{String(cookStep + 1).padStart(2, '0')}</div>
          <p className="cook-instruction">{cookingRecipe.steps[cookStep]}</p>
          <div className="cook-navigation"><button className="subtle-button" disabled={cookStep === 0} onClick={() => setCookStep(s => Math.max(0, s - 1))}>Etapa anterior</button>{cookStep < cookingRecipe.steps.length - 1 ? <button className="add-button" onClick={() => setCookStep(s => s + 1)}>Próxima etapa <ArrowRight size={16} /></button> : <button className="add-button" onClick={() => setShowCookFinish(true)}><Check size={16} /> Concluir preparo</button>}</div>
        </section>
        <aside className="cooking-side">
          <div className="cook-panel"><h3><ShoppingBasket size={17} /> Ingredientes</h3><p>Marque conforme for separando.</p>{cookingRecipe.ingredients.map(item => <label className={'cook-ingredient ' + (checkedIngredients.includes(item.id) ? 'done' : '')} key={item.id}><input type="checkbox" checked={checkedIngredients.includes(item.id)} onChange={e => setCheckedIngredients(items => e.target.checked ? [...items, item.id] : items.filter(id => id !== item.id))} /><span className="cook-check"><Check size={13} /></span><span>{item.name}</span><b>{formatMeasurement(item.amount, item.unit)}</b></label>)}</div>
          <div className="cook-panel timer-panel"><h3><Timer size={17} /> Temporizador</h3><div className="timer-display">{String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:{String(timerSeconds % 60).padStart(2, '0')}</div><div className="timer-controls"><input aria-label="Minutos do temporizador" type="number" min="1" max="240" value={timerInput} onChange={e => setTimerInput(Math.max(1, Number(e.target.value)))} disabled={timerRunning} /><span>minutos</span><button className="add-button" onClick={() => { if (timerRunning) setTimerRunning(false); else if (timerSeconds > 0) setTimerRunning(true); else { setTimerSeconds(timerInput * 60); setTimerRunning(true) } }}>{timerRunning ? <Pause size={15} /> : <Play size={15} />}{timerRunning ? 'Pausar' : timerSeconds > 0 ? 'Continuar' : 'Iniciar'}</button><button className="timer-reset" onClick={() => { setTimerRunning(false); setTimerSeconds(0) }} aria-label="Zerar temporizador"><RotateCcw size={16} /></button></div></div>
          <div className="cook-tip"><Leaf size={17} /> Sua tela tentará permanecer ativa enquanto você cozinha, se o navegador permitir.</div>
        </aside>
      </div>
    </div>}

    {showCookFinish && cookingRecipe && <div className="modal-backdrop cook-finish-backdrop"><form className="form-modal cook-finish-modal" onSubmit={e => { e.preventDefault(); finishCooking() }}><div className="form-head"><div><span className="eyebrow">MAIS UMA MEMÓRIA</span><h2>Como ficou?</h2></div><button type="button" className="modal-close" onClick={() => setShowCookFinish(false)}><X /></button></div><p className="finish-subtitle">Registre o resultado de {cookingRecipe.title}. Tudo é opcional, menos sua avaliação.</p><label>Sua avaliação <div className="rating-stars">{[1,2,3,4,5].map(n => <button type="button" key={n} className={n <= cookRating ? 'selected' : ''} onClick={() => setCookRating(n)}>★</button>)}</div></label><label>Foto do prato (opcional)<span className="photo-upload"><Camera size={17} /> {cookPhoto ? 'Foto adicionada' : 'Escolher foto'}<input type="file" accept="image/*" capture="environment" onChange={e => readCookPhoto(e.target.files?.[0])} /></span>{cookPhoto && <img className="cook-photo-preview" src={cookPhoto} alt="Foto do prato preparado" />}</label><label>Notas sobre o preparo<textarea rows={4} value={cookNotes} onChange={e => setCookNotes(e.target.value)} placeholder="O que você mudaria na próxima vez? Ficou do jeito esperado?" /></label><button className="add-button full-button" type="submit"><Check size={16} /> Salvar registro</button></form></div>}

    {toast && <div className="toast"><Check size={16} /> {toast}</div>}
  </div>
}

export default App
