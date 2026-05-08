# FarmaGestor

Sistema de gestão de farmácia em React + Vite, ajustado para usar Firebase/Firestore e para rodar como aplicativo de PC com Electron.

## O que foi preparado

- Persistência migrada do `localStorage` para Firebase/Firestore quando as variáveis `VITE_FIREBASE_*` estiverem preenchidas.
- Fallback automático para `localStorage` quando o Firebase ainda não estiver configurado.
- Tela de login simples com PIN local, sem cadastro de usuários, pensada para uso em um único computador.
- Nome da farmácia configurável em **Configurações > Dados da Farmácia**.
- Exportação de dados em `.xlsx` e `.csv` em **Configurações > Backup e exportação**.
- Atalhos de teclado para navegação rápida e PDV.
- Confirmação antes de exclusões importantes.
- Popups/modais fechando ao clicar fora da janela.
- Ícone próprio do aplicativo para Windows/Electron.
- Sincronização em tempo real dos dados principais: produtos, clientes, vendas, caixa, movimentações, receitas, notas importadas e configurações.
- Upload de anexos de receitas para Firebase Storage. Se o Storage não estiver configurado ou falhar, o app salva o anexo em base64 como fallback.
- Estrutura de desktop com Electron e geração de instalador Windows via `electron-builder`.
- Regras iniciais de Firestore e Storage em `firestore.rules` e `storage.rules`.

## Instalação

```bash
npm install
```

> Use `npm install` na primeira instalação para gerar o `package-lock.json` com as dependências de Firebase/Electron.

## Login local

Ao abrir o sistema, aparece uma tela de login local.

PIN padrão:

```txt
1234
```

Você pode alterar ou desativar esse PIN em:

```txt
Configurações > Acesso local
```

Esse PIN é apenas para liberar o uso no computador. Ele não cria usuários e não substitui as regras de segurança do Firebase.

## Backup e exportação

A exportação fica em:

```txt
Configurações > Backup e exportação
```

Opções disponíveis:

- `.xlsx`: recomendado para backup completo, com abas separadas para produtos, lotes, clientes, vendas, itens de vendas, caixa, receitas, notas fiscais, movimentos e configurações.
- `.csv`: gera um arquivo único em CSV com os dados principais, útil para abrir em Excel, LibreOffice ou Google Sheets.

Os arquivos são baixados na pasta padrão de downloads do Windows.

## Atalhos de teclado

Pressione `F1` dentro do programa para abrir a janela de atalhos.

Principais atalhos:

```txt
Ctrl+1  Dashboard
Ctrl+2  Estoque
Ctrl+3  Vendas / PDV
Ctrl+4  Caixa
Ctrl+5  Clientes
Ctrl+6  Farmácia Popular
Ctrl+7  Relatórios
Ctrl+8  Configurações
Ctrl+B  Abrir/fechar menu lateral
Ctrl+L  Bloquear sistema
F2      Buscar produto no PDV
F4      Finalizar venda no PDV
F6      Ir para desconto no PDV
```

## Configurar Firebase

1. Crie um projeto no Firebase Console.
2. Adicione um app Web e copie o objeto `firebaseConfig`.
3. Ative os produtos:
   - Firestore Database
   - Storage
   - Authentication > Sign-in method > Anonymous
4. Copie `.env.example` para `.env.local`:

```bash
cp .env.example .env.local
```

No Windows PowerShell, você também pode usar:

```powershell
Copy-Item .env.example .env.local
```

5. Preencha o `.env.local`:

```env
VITE_FIREBASE_API_KEY="sua_api_key"
VITE_FIREBASE_AUTH_DOMAIN="seu-projeto.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="seu-projeto"
VITE_FIREBASE_STORAGE_BUCKET="seu-projeto.appspot.com"
VITE_FIREBASE_MESSAGING_SENDER_ID="000000000000"
VITE_FIREBASE_APP_ID="1:000000000000:web:xxxxxxxxxxxxxxxx"
VITE_FIREBASE_STORE_ID="matriz"
```

## Estrutura no Firestore

O app salva os estados em:

```txt
stores/{VITE_FIREBASE_STORE_ID}/appState/products
stores/{VITE_FIREBASE_STORE_ID}/appState/customers
stores/{VITE_FIREBASE_STORE_ID}/appState/sales
stores/{VITE_FIREBASE_STORE_ID}/appState/movements
stores/{VITE_FIREBASE_STORE_ID}/appState/cash
stores/{VITE_FIREBASE_STORE_ID}/appState/customer_payments
stores/{VITE_FIREBASE_STORE_ID}/appState/inventory_movements
stores/{VITE_FIREBASE_STORE_ID}/appState/invoices
stores/{VITE_FIREBASE_STORE_ID}/appState/recipes
stores/{VITE_FIREBASE_STORE_ID}/appState/settings
```

Anexos de receitas vão para o Storage em:

```txt
stores/{VITE_FIREBASE_STORE_ID}/recipes/{recipeId}/arquivo
```

## Regras Firebase

Arquivos incluídos:

- `firestore.rules`
- `storage.rules`
- `firebase.json`

Para publicar regras usando Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
firebase use seu-projeto
firebase deploy --only firestore:rules,storage
```

As regras atuais exigem usuário autenticado. Como o app usa login anônimo automaticamente, é necessário ativar o provedor Anonymous no Firebase Authentication.

## Rodar no navegador

```bash
npm run dev
```

Acesse:

```txt
http://127.0.0.1:3000
```

Agora o Vite usa `--strictPort`. Se a porta 3000 estiver ocupada, ele vai avisar em vez de abrir outra porta e confundir o Electron.

## Rodar como app de PC em desenvolvimento

```bash
npm run desktop:dev
```

Esse comando sobe o Vite e abre o Electron.

## Gerar instalador para Windows

```bash
npm run desktop:build
```

O instalador será gerado na pasta:

```txt
release/
```

Arquivo esperado:

```txt
release/FarmaGestor-Setup-1.0.0.exe
```

Se o Windows mostrar erro de permissão ao extrair `winCodeSign` com mensagem sobre `symbolic link`, abra o PowerShell como Administrador, apague o cache e rode novamente:

```powershell
Remove-Item "$env:LOCALAPPDATA\electron-builder\Cache\winCodeSign" -Recurse -Force
npm run desktop:build
```

## Arquivos principais alterados/adicionados

```txt
src/components/AppLogo.tsx       # logo visual usado no app
src/components/LoginScreen.tsx   # tela de login local com PIN
src/lib/exportData.ts            # exportação .xlsx e .csv
src/lib/firebase.ts              # inicialização do Firebase, Auth anônimo, Firestore e Storage
src/hooks/usePersistentState.ts  # hook de persistência local + Firestore
src/lib/fileStorage.ts           # upload de anexos de receitas
src/hooks/useSystem.ts           # persistência, configurações e dados centrais
src/pages/Settings.tsx           # configurações, exportação, PIN local e dados da farmácia
src/pages/FarmaciaPopular.tsx    # anexos, confirmação de exclusão e popups clicáveis fora
src/pages/Inventory.tsx          # popups clicáveis fora e confirmações existentes
src/pages/Customers.tsx          # popups clicáveis fora e confirmação de exclusão
src/pages/Cashier.tsx            # popup clicável fora
src/pages/POS.tsx                # popup clicável fora e atalhos de PDV
src/App.tsx                      # login, navegação, atalhos globais e nome da farmácia
src/vite-env.d.ts                # tipos das variáveis VITE_FIREBASE_*
electron/main.cjs                # janela principal desktop com ícone
build/icon.ico                   # ícone Windows
build/icon.png                   # ícone base
public/favicon.ico               # favicon do app
public/icon.png                  # ícone web
firebase.json                    # config de regras
firestore.rules                  # regras iniciais Firestore
storage.rules                    # regras iniciais Storage
.env.example                     # variáveis Firebase
```

## Observações importantes

- As chaves `VITE_FIREBASE_*` são públicas por natureza em apps Web/Electron. A segurança real deve ficar nas regras do Firebase e no sistema de autenticação.
- As regras incluídas são um ponto de partida. Para uso real com funcionários e permissões, o ideal é trocar o login anônimo por login com e-mail/senha e regras por perfil.
- Para o seu cenário de farmácia familiar em um único computador, a estrutura atual é suficiente e mantém o app simples de usar.
- A estrutura atual mantém o modelo do projeto original para acelerar a migração. Em uma versão maior, o ideal seria salvar cada produto, venda e cliente como documento individual no Firestore para escalar melhor.
