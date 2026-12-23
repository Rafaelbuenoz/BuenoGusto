# Bueno Gusto

Caderno pessoal de receitas, com visual gastronômico premium e arquitetura local-first.

## Stack
- React + TypeScript + Vite
- Tailwind CSS v4 (pipeline Vite)
- IndexedDB para receitas, listas de compras, preços e histórico
- PWA com manifest e service worker
- Vercel Functions para integração de IA no servidor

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

## Recursos
- Dashboard, cadastro, edição, busca e favoritos.
- Modo cozinha com passos, timer e tela ativa quando suportado.
- Registro de preparos com fotos, notas e avaliação.
- Listas de compras múltiplas e consolidação de ingredientes.
- Gestão de custos e histórico de preços.
- Assistente de IA para analisar foto de prato, foto de ingredientes, foto de receita e texto.
- Revisão editável do rascunho da IA antes de salvar.
- Backup e restauração em JSON.
- Persistência local via IndexedDB.

## Configuração da IA

A IA usa a OpenAI Responses API por uma função server-side em `/api/ai`. A chave nunca deve ser enviada ao navegador.

1. Crie uma chave de API na plataforma OpenAI.
2. Na Vercel, abra Project Settings > Environment Variables.
3. Adicione `OPENAI_API_KEY` com a chave secreta.
4. Opcionalmente, defina `OPENAI_MODEL` (padrão: `gpt-6.1-terra`).
5. Faça um novo deploy para disponibilizar a função.

Para desenvolvimento local, use um arquivo `.env.local` com essas variáveis. Não faça commit desse arquivo. A API é cobrada separadamente da assinatura ChatGPT e depende de créditos/faturamento da plataforma OpenAI.

**Segurança:** o endpoint é público nesta versão sem login. Antes de divulgar amplamente, configure proteção contra abuso/limites de requisição na camada da Vercel. O endpoint limita tamanho de texto e imagem, mas esses limites não substituem rate limiting.

## Dados e privacidade
As receitas e dados pessoais ficam no navegador/dispositivo. A imagem ou texto enviados ao assistente são encaminhados à OpenAI para análise quando o usuário solicita. A chamada usa `store: false`; isso não substitui a política de retenção e tratamento do provedor. Limpar os dados do site pode apagar o caderno. Exporte backups regularmente.

## Próximas etapas
1. Validar build e fluxo real com chave de API configurada.
2. Refinar importação por URL e extração de receitas externas.
3. Testes e endurecimento do endpoint público.
4. Sincronização opcional futura com Supabase.

## Deploy na Vercel
- Build Command: `npm run build`
- Output Directory: `dist`
