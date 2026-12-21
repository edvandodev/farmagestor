# FarmaGestor

Sistema de gestão de farmácia em React + Vite, ajustado para usar Firebase/Firestore e para rodar como aplicativo de PC com Electron.

## Atualizações do Windows

Instale a versão 1.2.10 uma vez em cada PC que usa o FarmaGestor Operacao. Antes de atualizar, exporte um backup JSON. Na tela de entrada, abra **Atualizar o FarmaGestor**. Ali ou em **Configurações > Sistema**, clique em **Verificar atualizações**, depois em **Baixar atualização**. Termine as vendas e confirme **Reiniciar e instalar**. O aplicativo não instala ao sair. A consulta precisa de internet e de uma versão estável publicada com os arquivos de instalação.

### Preparação do GitHub

1. Em edvandodev/farmagestor, abra Settings > Secrets and variables > Actions. Crie o segredo de repositório `FIREBASE_WEB_ENV` com as linhas VITE_ENABLE_FIREBASE=true, VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET e VITE_FIREBASE_APP_ID no formato NOME=valor, uma por linha, do mesmo projeto do instalador inicial. Esses valores de cliente ficam no aplicativo. Nunca inclua tokens, chaves privadas ou credenciais administrativas.
2. Revise os arquivos antes de fazer commit. A raiz Git fica um nível acima desta pasta. Inclua .github/workflows/farmagestor-windows.yml na raiz, os fontes atualizados, electron, scripts, public, build, configurações e os dois arquivos de pacote. Evite adicionar dados de pacientes, backups, .env.local, node_modules ou instaladores. O .env.local já rastreado precisa de revisão separada, pois o .gitignore não remove arquivos rastreados.
3. Envie o commit revisado ao GitHub. Para publicar a versão inicial, crie a tag v1.2.10 nesse commit e envie a tag. Confira a execução em Actions > FarmaGestor para Windows. O fluxo testa, compila e publica o instalador, o .blockmap e latest.yml em uma release pública. O instalador ainda não tem assinatura digital. Restrinja a criação de tags e configure assinatura para distribuição em produção.

### Próximas versões

Na pasta deste aplicativo, rode a sequência abaixo após revisar e salvar as melhorias em um commit na main. O exemplo aumenta o último número da versão. A tag precisa coincidir com a versão do package.json.

~~~powershell
npm version patch --no-git-tag-version
$tag = 'v' + (Get-Content package.json -Raw | ConvertFrom-Json).version
git add -- package.json package-lock.json
git commit -m "FarmaGestor $tag" -- package.json package-lock.json
git tag $tag
git push origin main
git push origin $tag
~~~

Apenas o envio da tag dispara a publicação. Para testar o ciclo completo, instale 1.2.10 em um PC de teste, publique uma versão superior e confirme a nova versão e os dados após reiniciar.

## O que foi preparado

- Persistência migrada do `localStorage` para Firebase/Firestore quando as variáveis `VITE_FIREBASE_*` estiverem preenchidas.
- Cópia local por conta para continuar operando após o primeiro login, se a conexão cair.
- Login com e-mail e senha do Firebase; as contas são criadas pelo administrador, sem cadastro aberto.
- Nome da farmácia configurável em **Configurações > Farmácia > Dados da farmácia**.
- Exportação de dados em `.xlsx` e `.csv` em **Configurações > Dados e acesso > Backup e exportação**.
- Atalhos de teclado para navegação rápida e PDV.
- Confirmação antes de exclusões importantes.
- Popups/modais fechando ao clicar fora da janela.
- Ícone próprio do aplicativo para Windows/Electron.
- Sincronização em tempo real dos dados principais: produtos, clientes, vendas, caixa, movimentações, receitas, notas importadas e configurações.
- Anexos novos de receitas salvos no computador ou no perfil do navegador. Dados da receita e metadados dos arquivos sincronizados pelo Firestore.
- Estrutura de desktop com Electron e geração de instalador Windows via `electron-builder`.
- Regras iniciais de Firestore e Storage em `firestore.rules` e `storage.rules`.

## Instalação

```bash
npm ci
```

Use Node.js 24 ou mais recente. `npm ci` instala as versões do `package-lock.json`.

## Login com e-mail e senha

Ao abrir o sistema, entre com uma conta já criada pelo administrador em **Firebase Console > Authentication > Users**. O aplicativo não permite cadastro aberto nem usa PIN local para autenticar.

Ative o provedor **Authentication > Sign-in method > E-mail/senha** no projeto antes do primeiro acesso.

## Backup e exportação

A exportação fica em:

```txt
Configurações > Dados e acesso > Backup e exportação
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
Ctrl+7  Contas
Ctrl+8  Relatórios
Ctrl+9  Configurações
Ctrl+B  Abrir/fechar menu lateral
Ctrl+L  Bloquear sistema
F2      Buscar produto no PDV
F4      Finalizar venda no PDV
F6      Ir para desconto no PDV
```

## Configurar Firebase

1. Crie um projeto no Firebase Console.
2. Adicione um app Web e copie o objeto `firebaseConfig`.
3. Ative Firestore Database e **Authentication > Sign-in method > E-mail/senha**. O Storage é opcional para anexos antigos e comprovantes de contas.
4. Preencha `.env.local` com as credenciais do app Web e inclua `VITE_ENABLE_FIREBASE=true`.
5. Em **Authentication > Users**, crie as contas que poderão entrar. O aplicativo não oferece cadastro público.
6. Publique as regras incluídas no repositório:

```powershell
firebase use farma-gestor-edb3c
firebase deploy --only firestore:rules,storage
```

## Estrutura no Firestore

Cada conta usa seu identificador (UID) do Firebase Authentication. O app salva seus estados em:

```txt
stores/account-{uid}/appState/{coleção}
```

Anexos antigos de receitas e comprovantes de contas podem estar no Storage em:

```txt
stores/account-{uid}/recipes/{recipeId}/arquivo
stores/account-{uid}/payables/{payableId}/arquivo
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
firebase use farma-gestor-edb3c
firebase deploy --only firestore:rules,storage
```

As regras dão acesso apenas à conta proprietária da base. Depois de publicadas, os dados das versões que usavam uma loja compartilhada ficam acessíveis ao administrador pelo console do Firebase.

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

### Testar a central de anexos

1. No Windows, execute `npm run desktop:dev` e entre com uma conta de teste. Abra **Clientes > Detalhes do cliente > Anexar receita > Gerenciar anexos** em um cliente cadastrado na Farmácia Popular.
2. Use uma imagem fictícia da receita, uma imagem fictícia de documento e um PDF fictício de cupom. Escolha ou arraste os arquivos, revise as prévias, defina as categorias e use **Confirmar anexos** e **Salvar receita**.
3. Abra cada documento nos detalhes do cliente ou em **Farmácia Popular > Receitas**. Use **Editar receita** para anexar um cupom emitido depois.
4. Para testar um scanner, conecte o equipamento com driver WIA. Clique em **Digitalizar**, escolha o scanner e clique em **Capturar página** para cada página. Use **Cancelar digitalização** durante uma captura para voltar à lista sem incluir a página em andamento.

A central aceita JPEG, PNG, WebP, GIF, BMP e PDF com menos de 10 MB por arquivo. No Windows, os arquivos novos ficam em `Documentos\FileGestor\Anexos`. O aplicativo também lê os anexos antigos em `%APPDATA%\FarmaGestor\recipe-attachments`. No navegador, os arquivos ficam no IndexedDB do perfil e endereço usados. O Firestore sincroniza o cadastro e os metadados, como o nome e a categoria. Abra o anexo no computador ou perfil do navegador em que o salvou.

Para preservar os documentos do Electron, inclua `FileGestor\Anexos` e, se existir, a pasta legada `recipe-attachments` no backup do computador. A exportação JSON inclui os metadados dos anexos locais e as declarações de dívida cadastradas. A ausência de scanner WIA mantém a importação de imagens e PDFs disponível.

Durante uma atualização em desenvolvimento, uma versão antiga do processo principal do Electron pode continuar aberta. Nesse caso, o app pode salvar os novos anexos no IndexedDB do mesmo perfil. Para voltar a gravar na pasta de anexos, feche e reabra o Electron. Os arquivos já gravados no perfil continuam disponíveis nele.

## Instalar a versão de operação no Windows

```bash
npm run check
npm run desktop:build
```

Instalador gerado:

```txt
release-operacao/FarmaGestor-Operacao-Setup-1.2.5.exe
```

Cada conta nova começa com a base vazia no instalador e no navegador. O app usa o mesmo UID para reabrir os dados daquela conta nas próximas sessões. A atualização preserva a base legada, com restauração de um backup JSON disponível em **Configurações > Dados e acesso > Backup e exportação** caso o usuário queira importar dados antigos.

Entre com o e-mail e a senha da sua conta do FarmaGestor. Em **Configurações**, preencha os dados da farmácia e as taxas de cartão. Cadastre ou importe o estoque inicial em **Estoque** e abra o caixa com o saldo real antes da primeira venda.

Na primeira rodada, use uma conta de teste e dados fictícios. Cadastre um produto com lote, abra o caixa, faça uma venda à vista e uma a prazo, registre um recebimento e faça dois estornos parciais na mesma venda. Confira a quantidade em estoque, os movimentos do caixa e o saldo do cliente após cada etapa. Exporte e restaure um backup JSON na conta de teste, feche e reabra o aplicativo e confira se a base foi recuperada. Teste um PDF e o scanner se fizerem parte da rotina.

Se o Windows mostrar um erro de permissão sobre `symbolic link` na primeira extração de `winCodeSign`, abra o PowerShell como administrador e execute `npm run desktop:build` novamente na pasta do projeto. O Electron Builder reutiliza o cache nas próximas gerações.

## Resumo do dia e fechamento às 19h

O botão **Resumo do dia** fica ao lado do sino de alertas, no topo de qualquer tela. Consulte **Movimento** para ver vendas, estornos, recebimentos, saídas, vendas a prazo e repasses, ou **Contas a pagar** para ver as vencidas e as dos próximos sete dias. Use o seletor de data para consultar outro dia. A data usa o horário de Brasília. Entradas antigas de vendas a prazo sem meio registrado aparecem separadamente.

No aplicativo Windows do balcão, abra **Configurações > Fechamento diário e WhatsApp**. Ao ativar o fechamento, mantenha o FarmaGestor aberto com a conta do caixa autenticada. Às 19h, o aplicativo salva o resumo com os dados locais e bloqueia novas vendas do dia. As vendas reabrem no próximo dia. Se o computador ou o aplicativo estiver desligado, ao reabrir o sistema recupera o último horário de fechamento perdido desde a ativação. O resumo registra a última confirmação do Firebase e sinaliza pendências conhecidas.

### Ativar o envio pelo WhatsApp oficial

1. No [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/), configure o número da farmácia. Se quiser manter o mesmo número no aplicativo WhatsApp Business, confira a opção de coexistência e a elegibilidade no painel da Meta.
2. Cadastre um modelo com parâmetros posicionais no idioma **Português do Brasil**. Use `farmagestor_fechamento_diario` ou informe o nome aprovado nas configurações. Exemplo de corpo, com dez parâmetros na ordem usada pelo FarmaGestor:

   ```text
   FarmaGestor · Resumo do caixa de {{1}}.
   Vendas registradas no dia: {{2}}. Estornos registrados: {{3}}.
   Recebimentos por meio de pagamento: {{4}}.
   Total de saídas do caixa: {{5}}. Saldo a prazo das vendas do dia: {{6}}.
   Contas vencidas e a vencer em sete dias (quantidade e valor): {{7}}.
   Farmácia Popular. Repasse previsto das vendas do dia: {{8}}. Repasse recebido no dia: {{9}}.
   Última confirmação de sincronização: {{10}}. Consulte o painel da farmácia para ver os detalhes.
   ```

3. Em **Configurações > Fechamento diário e WhatsApp**, salve o número do dono com DDI (por exemplo, `+55` seguido de DDD e número). O destino sincroniza pelo Firebase com a mesma conta do caixa. Em **Conectar WhatsApp Business**, no aplicativo Windows, preencha o ID do telefone da farmácia na Meta, a versão da Graph API, o nome do modelo aprovado e um token com permissão `whatsapp_business_messaging`. Use um número que concordou em receber o fechamento. O token fica protegido pelo Windows nesse computador.
4. Salve e deixe o programa aberto no próximo fechamento. O Dashboard mostra se a Meta aceitou ou recusou o envio. A aceitação pela API antecede a entrega no aparelho. Falhas confirmadas podem ser tentadas de novo após 15 minutos enquanto aquele fechamento for o mais recente. Quando a Meta não confirma o resultado de uma requisição, confira o WhatsApp do dono para evitar duplicatas.

O WhatsApp recebe apenas valores agregados. Os nomes e valores individuais das contas ficam no painel. A ativação do fechamento e as credenciais de envio pertencem ao computador do balcão. Remover o número de destino pausa o envio pela conta.

## Arquivos principais alterados/adicionados

```txt
src/components/AppLogo.tsx       # logo visual usado no app
src/components/LoginScreen.tsx   # login com e-mail e senha, sem cadastro aberto
src/lib/exportData.ts            # exportação .xlsx e .csv
src/lib/firebase.ts              # inicialização do Firebase Auth, Firestore e Storage
src/hooks/usePersistentState.ts  # hook de persistência local + Firestore
src/lib/fileStorage.ts           # Persistência e leitura dos anexos
src/hooks/useSystem.ts           # persistência, configurações e dados centrais
src/pages/Settings.tsx           # configurações, exportação e dados da farmácia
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
- As regras bloqueiam contas anônimas e aceitam somente o provedor E-mail/senha. Publique-as no projeto antes de usar o app.
- Para o seu cenário de farmácia familiar em um único computador, a estrutura atual é suficiente e mantém o app simples de usar.
- A estrutura atual mantém o modelo do projeto original para acelerar a migração. Em uma versão maior, o ideal seria salvar cada produto, venda e cliente como documento individual no Firestore para escalar melhor.
