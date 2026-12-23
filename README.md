# Bueno Gusto

Caderno pessoal de receitas, com visual gastronômico premium e arquitetura local-first.

## Stack
- React + TypeScript + Vite
- Tailwind CSS v4 (pipeline Vite)
- IndexedDB para receitas e lista de compras
- PWA com manifest e service worker

## Rodar localmente
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Primeira versão
- Dashboard e navegação responsiva.
- Receita inicial: pavê de chocolate cremoso.
- Cadastro manual de receitas.
- Busca por nome e ingrediente.
- Favoritos.
- Ajuste de porções e lista de compras consolidada por ingrediente/unidade.
- Backup e restauração em JSON.
- Persistência local via IndexedDB.

## Dados e privacidade
Os dados ficam no navegador/dispositivo. Limpar os dados do site pode apagá-los. Exporte backups regularmente. Não há login, sincronização ou envio de dados para servidor nesta versão.

## Próximas etapas
1. Testes de build e validação de experiência em dispositivos.
2. Modo cozinha com passos, timers e tela ativa.
3. Registro de preparo com fotos, notas e avaliação.
4. Custos e histórico de preços dos ingredientes.
5. Importação de receitas por texto e URL.
6. Integração de IA para leitura de fotos, mediante configuração segura de um serviço externo.
7. Sincronização opcional futura com Supabase.

## Deploy na Vercel
Importe este repositório na Vercel e mantenha os comandos padrão:
- Build Command: `npm run build`
- Output Directory: `dist`
