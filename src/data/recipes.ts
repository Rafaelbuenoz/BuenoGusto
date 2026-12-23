import type { Recipe } from '../types'

export const pavê: Recipe = {
  id: 'pave-classico',
  title: 'Pavê de chocolate cremoso',
  category: 'Doces',
  description: 'Camadas generosas de creme branco, biscoito champanhe e ganache de chocolate. Receita de família, sem pressa e com colherada feliz.',
  image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1200&q=85',
  prepMinutes: 35,
  cookMinutes: 15,
  servings: 12,
  difficulty: 'Fácil',
  favorite: true,
  createdAt: new Date().toISOString(),
  ingredients: [
    { id: 'i1', name: 'Leite condensado', amount: 790, unit: 'g' },
    { id: 'i2', name: 'Creme de leite', amount: 1200, unit: 'g' },
    { id: 'i3', name: 'Leite', amount: 1400, unit: 'ml' },
    { id: 'i4', name: 'Amido de milho', amount: 4, unit: 'colheres de sopa' },
    { id: 'i5', name: 'Biscoito champanhe', amount: 2, unit: 'pacotes' },
    { id: 'i6', name: 'Chocolate ao leite', amount: 290, unit: 'g' },
    { id: 'i7', name: 'Cacau em pó 50% (opcional)', amount: 2, unit: 'colheres de sopa' },
    { id: 'i8', name: 'Essência de baunilha (opcional)', amount: 1, unit: 'colher de chá' },
  ],
  steps: [
    'Dissolva o amido em parte do leite ainda frio. Misture com o leite condensado e o restante do leite em uma panela.',
    'Leve ao fogo médio, mexendo sem parar, até engrossar. Desligue e incorpore quatro caixas de creme de leite e a baunilha.',
    'Em um refratário, faça uma camada fina de creme. Passe rapidamente os biscoitos no leite e distribua por cima.',
    'Alterne camadas de creme e biscoito, terminando com creme. Leve à geladeira enquanto prepara a cobertura.',
    'Derreta o chocolate e misture com as duas caixas restantes de creme de leite até formar uma ganache lisa. Se quiser, adicione o cacau.',
    'Espalhe a ganache sobre o pavê e leve à geladeira por pelo menos 4 horas antes de servir.',
  ],
}