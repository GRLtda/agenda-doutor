# Sidebar com etapas (`StepDrawer`)

Documento canônico do padrão de sidebar. **Toda sidebar usa `StepDrawer`**, com
uma ou mais etapas (uma etapa só esconde as barras). Nenhuma tela usa `<SideDrawer>`
direto, e o teste `npm run test:step-drawer` varre `src/` para garantir isso. Não monte
cabeçalho, barras de etapa, botão de fechar ou rodapé à mão em cada tela: foi isso que deixou as sidebars diferentes
umas das outras (uma com ícone, outra sem; bolinhas numa, barras na outra).

- **Modelo visual aprovado (interativo, web e celular):**
  [modelo-sidebar-etapas.html](Design%20System/modelo-sidebar-etapas.html). Abra
  no navegador, mude etapas, botões do meio, informação à direita, faixa de erro e
  as anotações numeradas.
- **Componentes:** [StepDrawer.vue](../src/components/global/StepDrawer.vue) e
  [StepDrawerAction.vue](../src/components/global/StepDrawerAction.vue). Por baixo
  usam o [SideDrawer](../src/components/global/SideDrawer.vue) e o `AppButton`.
- **Exemplo de referência:** [CheckoutModal.vue](../src/components/modals/CheckoutModal.vue)
  (Finalizar atendimento, com informação à direita e botão do meio).

## Anatomia

Os números são os mesmos do modelo HTML. No celular a gaveta sobe de baixo, com cantos arredondados em cima.

| # | Parte | Web | Celular |
| --- | --- | --- | --- |
| 1 | Fechar de fora: círculo branco à esquerda do painel (vem do `SideDrawer`) | Aparece | **Não existe** |
| 2 | Fechar de dentro: quadrado cinza de 36px no cabeçalho | **Não existe** | Aparece |
| 3 | Título (20px, 600) e subtítulo (14px, cinza). **Sem ícone no título** | Sim | Sim |
| 4 | Informação à direita (rótulo pequeno e valor grande, ex.: Total). Opcional | À direita do título | Desce para uma linha abaixo do título (rótulo à esquerda, valor à direita) |
| 5 | Etapas em barras de 4px, todas do mesmo tamanho | “N. Nome” e resumo vivo | Só “N. Nome” |
| 6 | Conteúdo da etapa atual, com rolagem própria e topo reiniciado a cada troca | Sim | Sim |
| 7 | Voltar / Cancelar, ponta esquerda | Ícone e texto | Só ícone, 44px |
| 8 | Botões do meio (0 a 2), centralizados entre as pontas | Ícone e nome | 1 botão: ícone e nome curto. 2 botões: só ícone |
| 9 | Continuar / ação final, ponta direita, único botão azul | Ícone e texto | Ocupa o espaço que sobra |

### Botão de fechar: um por plataforma, nunca os dois

O `SideDrawer` já esconde o círculo de fora em telas de até 768px. O `StepDrawer`
faz o contrário com o X de dentro: ele só é exibido em telas de até 768px. Não
crie um X próprio no cabeçalho de uma sidebar.

### Etapas

- Barra concluída em verde, atual em azul, próximas em cinza.
- Cada item tem `label` (nome) e `description` opcional, que é o **resumo vivo**
  da etapa (“3 procedimentos”, “R$ 450,00 recebido”). A descrição some no celular.
- Só dá para voltar a uma etapa já concluída clicando na barra. Avançar é sempre
  pelo Continuar, que valida a etapa. Etapas futuras ficam desabilitadas.

### Rodapé

- Etapa 1: o botão da esquerda é **Cancelar** (X) e fecha o painel, com a
  animação de saída do `SideDrawer`. Nas demais, **Voltar** (seta).
- Última etapa: o botão da direita vira a ação final (`finish-label`, ícone de
  check por padrão) e dispara `@finish`. Os demais viram **Continuar** (seta).
- `loading`: o botão final mostra o carregamento e todos os outros ficam
  desabilitados, inclusive as barras de etapa.
- `error`: faixa vermelha acima dos botões com o motivo e o próximo passo
  (“**Não foi possível finalizar.** A conexão caiu antes de salvar…”). O botão
  final vira “Tentar finalizar de novo” (“Tentar de novo” no celular). Não use
  toast para falha de envio. Erros de campo continuam no próprio campo, conforme
  o [AGENTS.md](../AGENTS.md).
- Alturas: 40px na web e 44px no celular (`AppButton` `md` e `lg`).

## Como usar

```vue
<StepDrawer
  v-model:step="step"
  title="Finalizar atendimento"
  :subtitle="`${patientName} · ${appointmentDate} às ${appointmentTime}`"
  :steps="steps"
  finish-label="Finalizar"
  :loading="isLoading"
  :error="submitError"
  :before-next="validateStep"
  @finish="submit"
  @close="$emit('close')"
>
  <!-- Opcional: informação à direita do título -->
  <template #aside>
    <span>Total</span>
    <strong>{{ formatCurrency(total) }}</strong>
  </template>

  <!-- Opcional: botões do meio, no máximo 2 -->
  <template #footer-middle>
    <StepDrawerAction :icon="Calendar" label="Agendar retorno" short-label="Retorno" @click="agendarRetorno" />
    <StepDrawerAction :icon="Save" label="Salvar rascunho" short-label="Rascunho" @click="salvarRascunho" />
  </template>

  <!-- Conteúdo da etapa atual -->
  <EtapaResumo v-if="step === 1" />
  <EtapaRecebimento v-else-if="step === 2" />
  <EtapaSaldo v-else />
</StepDrawer>
```

`steps` é uma lista de `{ label, description }`:

```js
const steps = computed(() => [
  { label: 'Resumo', description: `${items.value.length} procedimentos` },
  { label: 'Recebimento', description: `${formatCurrency(paid.value)} recebido` },
  { label: 'Saldo pendente', description: hasBalance.value ? 'A receber' : 'Quitado' },
])
```

### Props do `StepDrawer`

| Prop | Padrão | Uso |
| --- | --- | --- |
| `title` (obrigatória) | | Título. Sem ícone. |
| `subtitle` | `''` | Linha de apoio abaixo do título. |
| `subtitle-badge` | `false` | Mostra o subtítulo como etiqueta cinza (fundo `--ds-slate-100`, raio 4px, 12px). Usado no dia e horário de Detalhes do agendamento. |
| `steps` | uma etapa sem nome | `[{ label, description? }]`. Sem `steps` (ou com um item) o painel é de **etapa única**: sem barras. |
| `step` (`v-model:step`) | `1` | Etapa atual, de 1 até `steps.length`. |
| `first-step` | `1` | Primeira etapa disponível. Em edições que pulam etapas iniciais, ela mostra Cancelar no lugar de Voltar e as anteriores ficam como concluídas, sem clique. |
| `size` | `wide` | `wide` (680px) é o padrão. Use `xl` (800px) só para conteúdo em duas colunas ou formulários largos; `lg` (600px) para conteúdo curto. `xxl` (1100px) só para o editor de cargo, que tem menu lateral próprio. |
| `finish-label` | `Finalizar` | Nome da ação final (“Salvar alterações”, “Criar orçamento”). |
| `finish-icon` | `Check` | Ícone da ação final. |
| `loading` | `false` | Salvando. |
| `finish-disabled` | `false` | Desabilita só a ação final. |
| `next-disabled` | `false` | Desabilita só o Continuar enquanto a tela verifica algo. |
| `error`, `error-title` | `''`, “Não foi possível finalizar.” | Faixa de erro de envio. Troque o título para o verbo certo (“Não foi possível adicionar.”). |
| `retry-label`, `retry-short-label` | “Tentar finalizar de novo”, “Tentar de novo” | Texto do botão final depois de uma falha. |
| `cancel-label` | `Cancelar` | Texto do botão da esquerda na primeira etapa. |
| `before-next` | `null` | Função que recebe a etapa atual e devolve `false` (ou `Promise<false>`) para bloquear o Continuar. Mostre o erro no campo. |
| `body-class` | `''` | Classe extra no corpo, quando a tela precisa de fundo próprio. |
| `success` | `false` | Tela de sucesso: liga a celebração `.ds-celebrate` (degradê verde, faixa de luz e ondulação suaves) no cabeçalho e volta o corpo ao topo. Use junto do `StepSuccess`; veja [Celebração de conclusão](#celebração-de-conclusão). |
| `hide-finish` | `false` | Painel só de leitura: sem ação final. Sobra só o botão da esquerda, que ocupa a largura toda; use `cancel-label="Fechar"`. |
| `actions-footer` | `false` | Rodapé de **ações lado a lado**, sem o botão da esquerda: a ação final vem primeiro e ocupa o espaço, e os botões do meio (`footer-middle`) ficam logo depois. Só para painéis de detalhe com ações sobre o próprio registro (Detalhes do agendamento: Confirmar, Cancelar, Excluir). O fechar fica no círculo de fora (web) ou no X do cabeçalho (celular). Com `hide-finish` sobram só os botões do meio, na ponta direita. |
| `teleport-to` | `body` | Onde montar o painel (ex.: dentro do planejador em tela cheia). |
| `secondary-open`, `secondary-label` | `false`, “Painel secundário” | Painel secundário ao lado (slot `secondary`, evento `close-secondary`). Usado em Detalhes do agendamento > Execuções. |

Eventos: `update:step`, `next` (nova etapa), `back` (nova etapa), `finish`,
`close`, `close-secondary`. Slots: padrão (conteúdo), `aside`, `footer-middle`, `secondary`
e `overlay` (camada sobre o rodapé, como a folha “Cancelar agendamento”).

A validação final fica na tela: no `@finish`, valide tudo e, se faltar algo,
altere o `step` para a primeira etapa inválida e mostre o erro no campo.

## Botões do meio

- No máximo **2**. Mais que isso vira ação dentro do conteúdo da etapa.
- Sempre secundários (borda cinza, fundo branco, `StepDrawerAction`). Só o
  Continuar é azul.
- Sempre com ícone. Informe `label` (nome completo, também lido pelo leitor de
  tela quando só o ícone aparece) e `short-label` (nome curto do celular).
- Aparecem em todas as etapas. Para uma etapa só, use `v-if` na própria ação.
- `StepDrawerAction` aceita `icon-only` (só o ícone, também na web, para ações como Excluir),
  `tone="danger"` (vermelho, para ações destrutivas) e `aria-label` (nome lido pelo leitor de tela
  quando o texto visível é mais curto, como “Cancelar” para “Cancelar agendamento”).
- Mais um botão do meio não exige CSS novo: coloque-o dentro do slot
  `footer-middle`. O componente centraliza na web e ajusta ícone e texto no
  celular (`:only-child` decide entre ícone com nome curto e só ícone).

## Quem usa

| Sidebar | Arquivo | Observação |
| --- | --- | --- |
| Finalizar atendimento | `src/components/modals/CheckoutModal.vue` | Informação à direita (Total) e botão do meio “Agendar retorno”. |
| Adicionar procedimento | `src/components/modals/AddProcedureModal.vue` | Erro de envio na faixa do rodapé (“Não foi possível adicionar.”). |
| Novo/Editar orçamento | `src/components/modals/BudgetModal.vue` | `size="wide"`. |
| Nova conta a receber / despesa / Editar conta | `src/components/financeiro/FinanceiroContaDrawer.vue` | `size="xl"`. Erros nos campos após a primeira tentativa. |
| Novo/Editar/Remarcar/Reagendar agendamento | `src/components/pages/dashboard/CreateAppointmentModal.vue` | `size="lg"`. Na edição usa `first-step="2"`. |
| Novo/Editar procedimento | `src/components/pages/procedimentos/ProcedureFormDrawer.vue` | `size="xl"`. |
| Editar cargo / Novo cargo | `src/components/pages/configuracoes/permissions/RoleEditorDrawer.vue` | `size="xxl"`, etapa única com menu lateral próprio; leitura (`hide-finish`) para cargo protegido. |
| Acessos de um membro | `src/components/pages/configuracoes/permissions/MemberAccessDrawer.vue` | `size="xl"`; leitura (`hide-finish`) quando o ator não pode alterar. Conteúdo sem padding próprio. |
| Duplicar / Apagar cargo | `src/components/pages/configuracoes/permissions/RolesManager.vue` | `size="sm"`. |
| Registrar recebimento/pagamento | `src/components/financeiro/FinanceiroBaixaDrawer.vue` | Etapa única, `size="md"`. |
| Importar planejamento facial | `src/components/pages/appointments/ImportFacialPlanningDrawer.vue` | Etapa única. Erro de carga na lista, com **Tentar de novo**; o de importação, na faixa. |
| Novo planejamento facial | `src/components/pages/pacientes/FacialPlanningNameDrawer.vue` | `size="sm"`, `teleport-to` para a tela cheia do atendimento. `loading` e `error` na ficha: a falha aparece na faixa. |
| Novo/Editar bloqueio de agenda | `src/components/pages/calendario/ScheduleBlockModal.vue` | “Excluir” no meio (só na edição). Falhas na faixa. |
| Resolver conflitos do bloqueio | `src/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue` | Leitura (`hide-finish`), `size="lg"`. |
| Modelo de anamnese / Modelo de termo | `CreateAnamnesisModal.vue`, `CreateConsentTermModal.vue` (`configuracoes/modals`) | `size="xl"`. Falha ao salvar na faixa. |
| Convidar membro | `src/components/pages/configuracoes/modals/InviteEmployeeModal.vue` | Dois estados na mesma etapa: gerar convite e “Convite criado” com a celebração da anamnese anexada (check Lottie, “Tudo pronto”, botões que viram “Copiado”; Compartilhar no meio). Ver [Equipe](equipe.md). |
| Responder / Respostas da anamnese | `src/components/pages/dashboard/AnamnesisAnswersModal.vue` | Edição com “Responder”; leitura com `hide-finish`. |
| Detalhes do agendamento | `src/components/pages/dashboard/AppointmentDetailsModal.vue` | `actions-footer`: ação principal à esquerda (Confirmar, Iniciar atendimento ou Continuar), depois Cancelar e Excluir (só ícone, vermelho; pede confirmação com um segundo toque). Subtítulo com o dia e o horário (“07/12/2026 às 10:30”) como etiqueta cinza (`subtitle-badge`). No `aside`, “N de M”, anterior, próximo e, por último, ver execuções, lado a lado; sem lista de agendamentos (`totalCount` 0) o contador e as setas não aparecem. Painel secundário de execuções e folha de cancelamento no slot `overlay`. |
| Aplicar anamnese / Aplicar termo | `AssignAnamnesisModal.vue`, `AssignConsentTermModal.vue` (`pacientes/modals`) | Dois estados: aplicar e “anexada/aplicado”, ambos com a celebração (`success`, `StepSuccess`, `StepLinkCard`). Falha ao gerar o link na faixa. |
| Termo de consentimento (leitura) | `src/components/pages/pacientes/modals/ViewConsentTermModal.vue` | Baixar PDF (ação final) e Enviar ao paciente (meio), só se assinado. |
| Catálogo de workflows | `src/components/pages/workflows/WorkflowCatalog.vue` | Lista de modelos e detalhe na mesma etapa; “Usar modelo” só com um modelo aberto. |
| Nova automação, Mudar nome e descrição | `src/components/pages/workflows/WorkflowFormDrawer.vue` | Uma etapa, com nome e descrição. |
| Filtros e opções do calendário | `src/views/pages/calendario.vue` | “Aplicar filtros” fecha o painel. |
| Notas do paciente (atendimento) | `src/views/pages/atendimentos/InProgressAppointmentView.vue` | Leitura. |
| Novo/Editar kit, produto; Editar produto, Registrar entrada, Baixa administrativa | `KitFormDrawer.vue`, `StockForms.vue` (`components/estoque`) | Falhas e campos obrigatórios na faixa de erro. |
| Importar orçamento (aba Procedimentos) | `src/components/modals/ImportBudgetModal.vue` | **Etapa única**: sem barras de etapa, só título, lista e rodapé (Cancelar / Importar orçamento). Erro de importação na faixa do rodapé. |

## Celebração de conclusão

Quando a ação termina com sucesso dentro do mesmo painel (anamnese anexada, termo aplicado,
convite criado), o painel troca para uma tela de sucesso **igual nas três**, só com componentes:

- `StepDrawer success`: o cabeçalho recebe `.ds-celebrate` ([Animações](Design%20System/animacoes.md#celebração-de-conclusão)).
  O título muda para o resultado (“Anamnese anexada”, “Termo aplicado”, “Convite criado”).
- `StepSuccess` ([StepSuccess.vue](../src/components/global/StepSuccess.vue)): o check Lottie
  `check.json` (154px; 136px no celular), o eyebrow verde “Tudo pronto”, o título e o texto.
  Props `title`, `text` (ou slot), `eyebrow`, `label` (texto do leitor de tela).
- `StepLinkCard` ([StepLinkCard.vue](../src/components/global/StepLinkCard.vue)): link
  somente leitura (`FormInput`) e botão **Copiar** (`AppButton`, vira “Copiado”). Props `label`,
  `link`, `input-label`, `copied`, `hint`, `copied-hint`; evento `copy` (a tela copia e liga `copied`).
- O corpo troca de etapa com `<Transition name="ds-step" mode="out-in">`; o botão final do rodapé vira
  “Copiar link”/“Copiado”.

Não desenhe o check, o degradê ou o campo de link à mão. Teste: `npm run test:step-drawer`
(`tests/step-drawer-success.spec.js`). Para ver os painéis reais sem login:
`npm run dev:abas-paciente-preview` com `?aba=termos&modal=termo` ou `?aba=anamneses&modal=anamnese`.

## Sidebar de etapa única

Passando `steps` com um único item, o `StepDrawer` esconde as barras e mostra só título,
conteúdo e rodapé: Cancelar na esquerda e a ação final (`finish-label`) na direita, com
faixa de erro, carregamento e X do celular iguais às demais. Use isto em vez de montar
cabeçalho e rodapé à mão (exemplo: `ImportBudgetModal`).

## Sidebars de leitura e de etapa única

Não existe mais sidebar fora do padrão: as que não têm etapas usam o `StepDrawer` sem
`steps` e, quando só mostram informação, `hide-finish` com `cancel-label="Fechar"`. O
`SideDrawer` é só a casca (overlay, animação, círculo de fechar de fora, painel secundário)
e fica dentro do `StepDrawer`. O CSS antigo de `step-navigation-footer`, `mobile-close-btn`
e `close-btn-header` foi removido do `SideDrawer`.

Campos nativos e toasts de validação dentro do corpo de algumas sidebars ainda seguem as
regras de [formulários](Design%20System/formularios.md) e do `AGENTS.md`; o padrão acima
cobre cabeçalho, fechar, rodapé e a faixa de erro de envio.

## Conteúdo das janelas de agenda e paciente

Blocos `PatientPanel`, escolha de pessoa ou modelo com [ChoiceList](componentes-compartilhados.md#choicelist), resumo com
`SummaryRows`, conta com `MoneyLines` e chave com `SwitchRow`. Ícone animado nos botões da moldura: `stepIcon('nome')`, em
`src/components/global/stepIcon.js`.

`tests/step-drawer-payloads.spec.js` guarda o que cada uma dessas janelas envia à API, gravado **antes** do redesenho. Se ele falhar
depois de uma mudança visual, o erro está na mudança: não atualize a gravação. A única mudança autorizada desde então foi a data das
parcelas em mês curto. O comportamento das janelas está em `tests/step-drawer-agenda-fixes.spec.js`.

Prévia com dados inventados: `npm run dev:system-preview` e `/janelas.html?janela=agendar` (nomes em
`tests/system-preview/janelas.js`; `&estado=vazio`, `erro`, `erroEnviar` ou `carregando`).

## Conteúdo das janelas de dinheiro, funil, chat, equipe e automações

As mesmas peças, mais [ChipChoice](componentes-compartilhados.md#chipchoice), [MoneyField](componentes-compartilhados.md#moneyfield) e
[RowTool](componentes-compartilhados.md#rowtool). Campo que falta mostra o erro no próprio campo, na etapa dele.

`tests/step-drawer-payloads-sistema.spec.js` guarda o que cada uma envia, gravado **antes** do redesenho: não atualize a gravação.
Comportamento: `tests/step-drawer-janelas-sistema.spec.js`. Prévia: os nomes ficam em `tests/system-preview/janelas-sistema.js`;
no console, `medir()` aponta o que vaza da largura e `textos([...])` abre várias em seguida.

## Como testar

1. Abra uma sidebar acima em tela larga: deve haver só o círculo de fora, sem X
   dentro do cabeçalho.
2. Reduza para até 768px (ou abra no celular): o círculo some e o X de dentro aparece.
3. Na etapa 1, o botão da esquerda é Cancelar e fecha com a animação de saída. Nas
   demais, Voltar. Etapas futuras não respondem a clique, as concluídas voltam.
4. Na última etapa, o botão da direita mostra a ação final. Force uma falha: a faixa
   vermelha aparece e o botão vira “Tentar finalizar de novo”.
5. No Finalizar atendimento, confira “Agendar retorno” centralizado na web e como
   “Retorno” com ícone no celular.
6. Rode `npm run test:step-drawer`.

## Limitações conhecidas

- O rodapé do celular reserva espaço para no máximo 2 botões do meio.
- O `StepDrawer` não troca de etapa com animação própria: o conteúdo é montado pela
  tela. Telas que usam `v-show` preservam o estado entre etapas, as que usam `v-if`
  recriam o conteúdo.
- Em sidebars com painel secundário, abaixo de 1100px só o secundário fica visível (regra do
  `SideDrawer`, veja [Execuções](execucoes-workflows.md)).
