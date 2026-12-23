# Bueno Gusto

Caderno pessoal de receitas com visual gastronômico premium e arquitetura local-first.

## Stack
- React + TypeScript + Vite
- Tailwind CSS v4 (pipeline Vite)
- IndexedDB para receitas, listas, preços e histórico
- PWA com service worker, cache offline e instalação
- Vercel Functions para integração de IA no servidor

## Rodar localmente
```bash
npm install
npm run dev
```

## Build e testes
```bash
npm run test
npm run build
npm run preview
```

## Recursos
- Cadastro, edição, busca, categorias e favoritos.
- Modo cozinha com etapas, timer e tela ativa quando suportado.
- Registro de preparos com fotos, notas e avaliação.
- Listas de compras múltiplas e consolidação de ingredientes.
- Gestão de custos e histórico de preços.
- Assistente de IA para fotos e textos, com revisão antes de salvar.
- Backup JSON validado e restauração transacional.
- PWA instalável e cache offline de recursos visitados.
- Atualização do app com aviso antes de recarregar.
- Dados locais preservados entre versões do aplicativo.

## Offline e instalação
Acesse o Bueno Gusto uma primeira vez com internet. O service worker armazena a estrutura do app e os arquivos visitados; receitas, listas, preços e histórico ficam no IndexedDB do navegador. Depois, o app pode abrir sem conexão neste mesmo dispositivo e navegador.

A IA depende de internet e de uma chave de API configurada no servidor. Fontes externas, como Google Fonts, podem não carregar offline. O cache não é sincronização: os dados não são compartilhados entre dispositivos.

Use o botão de instalação quando o navegador o oferecer. No iPhone/iPad, use Compartilhar > Adicionar à Tela de Início no Safari.

## Backup e restauração
Exporte backups regularmente. A restauração substitui os dados atuais do dispositivo e é executada em uma transação do IndexedDB, para evitar uma restauração parcial em caso de falha. Backups antigos sem listas de compras ou preços são migrados com valores padrão.

## Configuração da IA
A IA usa a OpenAI Responses API por uma função server-side em `/api/ai`. A chave nunca deve ser enviada ao navegador.

1. Crie uma chave na plataforma OpenAI.
2. Na Vercel, abra Project Settings > Environment Variables.
3. Adicione `OPENAI_API_KEY`.
4. Opcionalmente, defina `OPENAI_MODEL`.
5. Faça um novo deploy.

Para desenvolvimento local, use `.env.local` e não faça commit desse arquivo. A API é cobrada separadamente da assinatura ChatGPT.

**Segurança:** o endpoint de IA é público nesta versão sem login. Antes de divulgar amplamente, configure proteção contra abuso e limite de requisições.

## Dados e privacidade
Receitas e dados pessoais ficam no navegador/dispositivo. Imagens e textos enviados ao assistente são encaminhados ao serviço de IA quando o usuário solicita. A chamada usa `store: false`, sem que isso substitua a política de retenção do provedor. Limpar os dados do site pode apagar o caderno. Exporte backups regularmente.

## Deploy na Vercel
- Build Command: `npm run build`
- Output Directory: `dist`
