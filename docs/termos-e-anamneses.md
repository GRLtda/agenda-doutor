# Listagens de Termos e Anamneses

## Assinatura pelo paciente

A página `/termo/:token` consulta e envia sem autenticação do CRM, inclusive
quando existe sessão expirada no navegador. Aceita desenho, nome digitado ou
imagem PNG/JPEG/WebP de até 5 MB. Ao voltar à aba Desenhar, o canvas é
reinicializado. Durante o envio, o botão fica desabilitado.

Erros da imagem aparecem junto à área de assinatura; falhas gerais aparecem
antes do botão e permanecem visíveis, preservando a assinatura para nova
tentativa. A mensagem usa tanto `message` quanto `error.message` da API e
identifica falha de conexão ou excesso de tamanho quando não há mensagem.
Editar a assinatura ou as confirmações limpa o erro. Falhas de envio não
dependem de toast. Contrato e limitações:
[Assinatura pública de termos](../../api-clinic/docs/CONSENT_TERMS.md).

Verificar em desktop e celular: alternar os três métodos, selecionar imagem
inválida/grande, simular conexão perdida e respostas 403/409/413/500/503,
confirmar mensagem persistente e nova tentativa. Teste das mensagens:
`node --test tests/consent-signature-error.test.js`.

Quando a página está dentro do iframe de “Neste aparelho”, depois de assinar ela
avisa a janela do CRM com `postMessage({ type: 'agenda:consent-signed', token })`,
só para a mesma origem. Veja [Aplicar termo](atendimento.md#aplicar-termo).

### Testes automatizados

Execute `npm run test:consent` em `crm-clinica`. O comando roda o teste de
mensagens com Node e a suíte Vitest configurada em `vitest.consent.config.js`.
As dependências de teste são Vitest, Vue Test Utils e JSDOM (26, compatível
com o runtime Node 22 usado pelo projeto).

- `tests/consent-view.spec.js` monta o componente real e verifica token,
  confirmações, envio digitado, desenho com mouse/toque, troca de abas,
  limpeza, upload válido/inválido/grande, falha de leitura, erro persistente,
  assinatura preservada, nova tentativa e bloqueio durante envio.
- `tests/consent-api-store.spec.js` verifica `skipAuth` nas duas chamadas
  públicas, propagação de erro sem toast e ciclo de carregamento do store.
- `tests/consent-signature-error.test.js` verifica ambos os contratos de
  mensagem, falha de conexão, 413 sem JSON e fallback HTTP.

Store, rota, confetti e APIs externos são simulados nos testes do componente;
canvas e FileReader também. Estes testes não substituem revisão visual nem
teste em navegador real. A cobertura do backend está descrita em
[Assinatura pública de termos](../../api-clinic/docs/CONSENT_TERMS.md#suíte-automatizada-do-módulo).

## Aplicar termo e anamnese

Ao abrir os modais de aplicação no paciente, a consulta inicial do WhatsApp é
silenciosa: não exibe toast de conexão ou desconexão. O status continua sendo
atualizado para habilitar o envio da notificação somente quando conectado.
Os dois modais usam `crmStore.getInitialStatus({ showToast: false })`; os
demais consumidores mantêm o comportamento padrão dos avisos.

Para verificar, abra os dois modais com WhatsApp conectado e desconectado:
não deve aparecer toast de status na abertura, e a opção de notificação deve
respeitar a disponibilidade da conexão. Na tela de conexão, confirme que o
aviso de sucesso continua aparecendo após conectar.

O painel de aplicar termo (modelos sugeridos, canais, QR code e linha do tempo)
está em [Aplicar termo](atendimento.md#aplicar-termo). A sugestão depende de ligar
o modelo a procedimentos em Configurações › Termos.

## Modelos em tabela

Em Configurações › Termos e Configurações › Anamneses, os modelos aparecem em tabela
([TemplatesTable](../src/components/pages/configuracoes/TemplatesTable.vue)): caixa de seleção por linha e no cabeçalho,
linha clicável (abre a edição) e menu de três pontos com Editar, Duplicar e Excluir.

- **Colunas:** Nome e Ações em ambas. Termos: Status, Criado em e Atualizado em (as datas
  somem no celular). Anamneses: Perguntas. No celular o nome quebra em linhas para a tabela caber sem rolar de lado.
- **Seleção em lote:** ao marcar linhas, a barra de seleção do `AppTableList` mostra
  uma cápsula que flutua sobre a tela, centralizada no rodapé da janela (não fica presa à tabela
  nem ao modal), com "N modelos selecionados", "Limpar seleção" e o botão azul "Ações ▾" com
  "Excluir modelos". A barra vem de [AppTableSelectionBar](componentes-compartilhados.md#apptableselectionbar)
  e flutua por padrão (também aceita `top`, `bottom` e `inline` em `selection-position`).
- **Exclusão:** sempre pede confirmação ([AppConfirmDialog](componentes-compartilhados.md)),
  apaga um a um pelas rotas já existentes e avisa o resultado ("2 modelos excluídos."; se
  algum falhar, quantos não puderam ser excluídos). Nenhuma rota nova na API.
- **Estados:** carregamento com linhas de esqueleto e lista vazia com botão "Criar novo modelo".

Para verificar: marque dois modelos, abra "Ações" e exclua; confira a confirmação, o aviso e
que a seleção some. Para ver a tabela sem login, use `npm run dev:controles`.

## Listagens

### Anamneses da clínica (`/anamneses`)

[AnamnesesListView.vue](../src/views/pages/anamneses/AnamnesesListView.vue) diz o que é da anamnese (situações, textos, enviar de novo); a tela em si é a peça comum `ClinicRecords`.

| Peça | Função |
| --- | --- |
| `global/ClinicRecords` | Topo, números, lista por data e o item aberto ao lado. Serve a qualquer lista da clínica |
| `global/SituationOverview` | Total, barra colorida e um número por situação (Pacientes usa a mesma) |
| `global/RecordPerson` | Faixa da pessoa: iniciais, telefone que copia e **Ver ficha** |
| `global/PatientPickButton` | Botão que pergunta "Para qual paciente?" e devolve quem foi escolhido |
| `composables/useClinicRecords` | Busca, números e a lista que cresce ao descer |
| `pages/anamneses/AnamnesisRecord` | Item aberto; `AnamnesisAnswers` e `AnamnesisWaiting` são os mesmos da ficha |

- **Números:** Esperando resposta (`Pendente`), Respondidas (`Preenchido`) e Expiradas (`Expirado`), da clínica toda; não mudam com a busca. Tocar filtra; tocar de novo, ou **Limpar**, tira. **Esconder expiradas** mostra só as outras duas (`Ativos`). O endereço aceita `?status=` com esses valores, como o Resumo usa.
- **Lista:** 30 por vez, da mais nova para a mais antiga, separada em Hoje, Ontem, Últimos 7 dias e meses (data em que foi aplicada). A cor das iniciais é a da situação.
- **Busca:** lupa ou tecla `/`; nome, telefone ou CPF, espera 300 ms.
- **Aberta:** no computador a primeira já vem aberta. Com até 620px de espaço, a lista ocupa a tela e abrir toma a tela inteira; o voltar do aparelho fecha.
- **Respondida:** respostas e **PDF**. A lista da API não traz as respostas: elas vêm de `GET /v2/anamneses/patient/:id` ao abrir. Se falhar, a mensagem fica no lugar, com **Tentar de novo**.
- **Esperando:** quando saiu, quando vence, se o link foi pelo WhatsApp, **Copiar link** (todos que veem a tela) e **Enviar de novo** (`anamneses.edit`), que pergunta antes. **Expirada** só tem **Enviar de novo**.
- **Aplicar** pede `anamneses.edit` e `pacientes.view`: escolhe a pessoa e abre `AssignAnamnesisModal`.
- **Paciente excluído** (`patientId` vazio, ou 404 ao abrir): a linha aparece, e no lugar da anamnese fica a frase, sem ficha, PDF, copiar nem envio.

Testes: `tests/consent-anamneses-list.spec.js`, em `npm run test:consent`. Para ver sem login: `npm run dev:system-preview`, em `/#/anamneses`.

### Termos da clínica (`/termos`)

[ConsentTermsListView.vue](../src/views/pages/termos/ConsentTermsListView.vue) usa a mesma `ClinicRecords`: números, lista por data, busca e celular funcionam como em Anamneses. O item aberto é `pages/termos/ConsentTermRecord`, e o termo em si (`ConsentTermReader`) é o mesmo da ficha.

- **Números:** Esperando assinatura (`Pendente`), Assinados (`Assinado`) e Expirados (`Expirado`). `?status=` aceita esses valores e `Ativos`.
- **Busca:** nome, telefone, CPF ou nome do termo.
- **Aberto:** a lista da API não traz o texto; ele vem de `GET /v2/consent-terms/patient/:id/:termo`. Se falhar, a mensagem fica no lugar, com **Tentar de novo**.
- **Assinado:** a linha diz o dia da assinatura. Aberto, mostra texto, assinatura, provas e **PDF**. **Enviar ao paciente** pede `termos.edit` e `marketing.enviar`, confere se o WhatsApp está conectado e pergunta antes.
- **Esperando:** se o link foi pelo WhatsApp (com falha no envio, só a faixa avisa), se o paciente já abriu, até quando vale, **Copiar link** (todos que veem a tela) e **Enviar de novo** (`termos.edit`), que pergunta antes. O link novo vale 30 dias e o antigo para de funcionar. **Expirado** só tem **Enviar de novo**.
- **Aplicar** pede `termos.edit` e `pacientes.view`: escolhe a pessoa e abre `AssignConsentTermModal`. Ao fechar, a lista recarrega, porque a pessoa pode ter assinado ali mesmo.
- **Paciente excluído:** igual a Anamneses.

Testes: `tests/consent-terms-list.spec.js`, em `npm run test:consent`. Para ver sem login: `npm run dev:system-preview`, em `/#/termos`.

## Erros e comportamento verificados nos testes visuais (11/11/2026)

- **Aplicar termo/anamnese sem modelo:** o erro aparece no próprio seletor
  ("Escolha o modelo de termo que o paciente vai assinar." / "...anamnese que o
  paciente vai responder."), sem toast, e some ao escolher um modelo.
- **Formulário público da anamnese** (`/anamnese/:token`): perguntas
  condicionais (sub-perguntas A, B...) aparecem quando a resposta do pai bate
  com `showWhenAnswerIs`. O renderer usa a mesma normalização da validação
  (`true`/"sim" -> "Sim", `false`/"nao" -> "Não"); antes, responder "Sim"
  exigia sub-perguntas que não eram exibidas e o envio ficava bloqueado sem
  explicação. Perguntas de texto longo crescem sozinhas com o conteúdo.
- **Falha ao enviar respostas:** mensagem amigável que informa que as respostas
  continuam preenchidas; sem texto técnico.
- **Termo já usado ou inválido** (`/termo/:token`) exibe "Link Inválido ou Expirado".
- **Anamnese pública** (`/anamnese/:token`): `AnamnesisLinkStatus.vue` mostra uma tela por
  motivo, a partir do status de `GET /anamnesis/public/:token`: 410 "Este link expirou" (com
  linha do tempo enviado/venceu/hoje), 409 "Você já respondeu este formulário" (com data e hora
  da resposta), 404 "Não encontramos este formulário", modelo sem perguntas "Formulário indisponível" e, para falha de
  rede, limite de tentativas ou indisponibilidade, "Não foi possível abrir agora" com **Tentar
  novamente** (recarrega o formulário). Cada tela tem ícone solto, "Por que isso aconteceu" e "O que
  fazer agora" num card centralizado; até 480px o card ocupa a largura toda. A API manda `code` e,
  nos erros 409/410, `details` ({ `clinicName`, `sentAt`, `expiresAt`, `answeredAt` }); sem
  `details`, a tela omite a linha do tempo e assume 7 dias. O envio mantém os campos preenchidos
  em falhas temporárias. Links antigos enviados em negrito podem trazer um ou dois asteriscos
  depois do código de 12 caracteres; a abertura e o envio usam o mesmo código sem eles. O prazo e o
  uso único continuam sob controle da API. Teste com `npm run test:consent` e dados fictícios.
- **Aviso de validade (paciente):** com o formulário aberto, uma linha discreta com ícone de relógio
  informa "Link válido até dd/mm/aaaa às hh:mm" (de `patientAccessTokenExpires`).
- **Tela de resposta (redesenho de 20/12/2026):** `AnswerAnamnesisView.vue` + `AnamnesisQuestionsRenderer.vue`
  + `AnamnesisQuestionInputs.vue`.
  - Cabeçalho fixo (respeita a área segura do iPhone) com clínica e barra de progresso "X de N respondidas"
    (conta as perguntas visíveis, inclusive condicionais ativas; `role="progressbar"`).
  - Folha única de até 720px: ficha, título, paciente, validade; uma pergunta por bloco com número que vira
    check verde ao responder e vermelho quando falta; sub-perguntas recuadas e rotuladas 2A, 2B.
  - Até 560px não há card em volta: o conteúdo usa a largura da tela. Campos de 16px (sem zoom no iPhone),
    opções de 48px de altura (Sim/Não em duas colunas, múltipla escolha em grade) e texto longo que cresce sozinho.
  - Validação: só espaços conta como vazio; `false` ("Não") é resposta. O erro aparece na pergunta
    ("Responda esta pergunta para enviar o formulário.") e um aviso acima do botão conta as pendências e some
    ao responder a última; o foco/rolagem vai à primeira pendente. Sem toast.
  - Falha de envio (conexão ou 5xx) mantém o formulário com aviso acima do botão; só 404/409/410 trocam a tela.
  - O rascunho fica em `localStorage` (chave `anamnesis-answers-<token>`), não mais em cookie: o limite de
    ~4 KB descartava textos longos em silêncio. O cookie antigo ainda é lido uma vez; o rascunho é apagado após o envio.
  - Sub-pergunta segue sempre a resposta atual: trocar Sim por Não a esconde (e a resposta dela não é enviada); voltar
    a Sim traz o texto digitado de volta. Só na leitura (modal da clínica) uma sub-pergunta já respondida continua visível.
  - O texto de declaração/LGPD ao fim do formulário não mudou. Payload: `{ answers: [{ qId, questionTitle, answer }] }`,
    sem respostas de sub-perguntas ocultas.
- **Aviso de validade (clínica):** ao aplicar uma anamnese (`AssignAnamnesisModal`), o aviso "O link
  vale por 7 dias" aparece antes de gerar e, depois, com a data exata de expiração. A validade
  padrão do link de anamnese é de 7 dias (`LINK_VALIDITY_DAYS` no modal); a do termo é de 30.

O teste `tests/consent-anamnesis-renderer.spec.js` (roda em `npm run test:consent`) garante que a sub-pergunta condicional aparece com resposta "Sim"/`true` e some com "Não"/`false`.

## Recarregar listas no detalhe do paciente

O paciente responde a anamnese e assina o termo em outra tela, e a ficha aberta não é avisada sozinha. Por isso há um botão só com ícone (seta circular) para recarregar:

- **Anamneses:** no cabeçalho, ao lado de **Aplicar**. Chama `fetchAnamnesisForPatient(id, { keepList: true })`.
- **Termos:** ao lado de **Novo**. Chama `fetchTermsForPatient(id, { keepList: true })`.

Na primeira carga, a lista e o item aberto mostram `AppSkeleton`; na recarga, a lista fica na tela e as setas correm até ela chegar. Com `keepList`, se a busca falhar a lista anterior é mantida, com toast explicando o motivo. O botão fica desabilitado enquanto carrega. O termo abre ao lado da lista, com texto e assinatura. Teste: `tests/consent-terms-reload.spec.js` (`npm run test:consent`).

## Anamnese na v2

As telas usam `/v2/anamneses` e `/v2/anamnesis-templates` (API: `docs/ANAMNESE_V2.md`).
A lista do paciente busca todas as páginas. Falhas mostram o motivo devolvido pela
API; o download lê o erro mesmo vindo como arquivo (`src/utils/blobError.js`).

## Termos na v2

As telas usam `/v2/consent-terms` e `/v2/consent-term-templates` (API: `docs/TERMOS_V2.md`).
A tela pública diz se o termo já foi assinado, se o link venceu, se não existe ou
se a conexão falhou (neste caso há “Tentar de novo”).

## Pergunta "Sim / Não / Não sei"

O editor de anamnese oferece esse tipo também em perguntas condicionais. O paciente escolhe entre três opções, e "Não sei"
conta como resposta.

## Texto seguro

O texto do termo e das anotações passa por `sanitizeRecordHtml` antes de aparecer, inclusive na página pública. A API limpa
ao gravar. Teste: `tests/consent-safe-html.spec.js`, em `npm run test:consent`.
