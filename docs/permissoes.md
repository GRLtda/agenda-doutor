# Permissões na interface

Como o CRM esconde o que o membro não pode. Regras, catálogo, API e auditoria: [api-clinic/docs/PERMISSOES.md](../../api-clinic/docs/PERMISSOES.md).

**Regra:** o que a pessoa não pode acessar **não existe no DOM**: item de menu, aba, card, botão, atalho, opção de menu, resultado de busca e rota. `disabled`, `v-show` e CSS não servem para isso. A tela só esconde; quem barra é a API.

## Peças

| Peça | Arquivo |
|---|---|
| Catálogo (espelho da API) | `src/permissions/catalog.ts` |
| Store | `src/stores/permissions.ts` (`can`, `canAny`, `canAll`, `scopeOf`, `mayRequest`, `load`, `syncVersion`) |
| Composable | `src/composables/usePermissions.ts` |
| Diretiva | `src/directives/can.ts` (`v-can`, registrada em `main.ts`) |
| Regras de rota e abas | `src/permissions/routeAccess.ts` |
| Guard | `src/permissions/guard.ts` (chamado no `beforeEach` de `src/router/index.js`) |
| Menu lateral | `src/components/layout/sidebarSections.ts` |
| Front atrasado | `src/permissions/staleAccess.ts` (usado pelo interceptor em `src/api/index.js`) |
| Resumo em linguagem natural | `src/permissions/summary.ts` |
| Grupos de áreas, categorias e textos de alcance da tela de cargos | `src/permissions/groups.ts` |
| Modelos prontos do editor | `src/permissions/presets.ts` |
| Permissões que dependem de outra | `src/permissions/dependencies.ts` |
| Erros da API | `src/permissions/apiError.ts` |
| Categoria profissional (não é permissão) | `src/permissions/memberCategory.ts` |
| Tela de gestão | `src/components/pages/configuracoes/permissions/` |

O lançamento é anunciado a dono e gerente pelo balão `cargos-permissoes` e pela tag "Novo" na aba ([Avisos](avisos-funcionalidades.md)).

## Carga e atualização

- As permissões chegam frescas no `/v2/auth/me` (a store de auth aplica a cada consulta) e em `GET /v2/permissions/me`.
- O perfil salvo no navegador **não** libera nada. Enquanto a store não está `ready`, `can()` responde `false` e nada protegido aparece (sem "piscada" no F5).
- O guard espera a carga. Se ela falhar, a URL é mantida e o `App.vue` mostra "Não conseguimos conferir seus acessos" (`PermissoesIndisponiveisView.vue`) no lugar da tela. "Tentar novamente" refaz a carga e reavalia a rota.
- Toda resposta protegida traz `X-Permissions-Version`. Quando muda (o dono alterou o acesso com a tela aberta), a store recarrega e menu e botões se ajustam sem relogar.

## Usando nas telas

```vue
<script setup>
import { usePermissions } from '@/composables/usePermissions'
const { can, canAny } = usePermissions()
</script>

<template>
  <AppButton v-if="can('atendimentos.iniciar')">Iniciar</AppButton>
  <button v-can="'financeiro.baixar'">Registrar pagamento</button>
  <section v-can.all="['financeiro.view', 'financeiro.valores']">…</section>
</template>
```

- Use `v-if="can(...)"` para componentes (nada é montado). `v-can` troca o elemento por um comentário e o devolve se a permissão for concedida.
- `user.role` é só a categoria (`owner`, `gerente`, `medico`, `recepcionista`) para rótulos e padrões de tela. Nunca decida acesso por ela: o teste `tests/permissions-static.spec.ts` falha se aparecer `user?.role === ...`.

## Rotas

Toda rota autenticada em `src/router/dashboard.js` declara `meta.permission`, `meta.permissionsAny` ou `meta.anyMember: true`. Rota sem declaração é negada e falha o teste de cobertura.

- Sem permissão: vai para a primeira tela permitida (`FALLBACK_ROUTE_ORDER`, sem revelar a pedida). Sem nenhuma, vai para "Sem acesso" (`/sem-acesso`).
- `/pacientes/:id/:tab?`: a aba é validada (`PATIENT_TAB_PERMISSIONS`); aba proibida cai na primeira permitida. A aba **Histórico** é o prontuário e exige `prontuarios.view`.
- `/atendimentos/:appointmentId/patient/:patientId` exige `atendimentos.iniciar`.
- Plano não esconde tela nem menu: o limite de cada plano é aplicado pela API. `usePlanAccess` só informa o plano atual.

## Menu lateral

`buildSidebarSections` filtra item e subitem por permissão. Subitem sem permissão some; grupo sem subitens some; seção vazia some inteira (ex.: sem `estoque.view`, "Operações" não existe). O atalho de Configurações (barra superior e menu da clínica) aparece para todos, porque a Identidade da Clínica é de toda a equipe.

## O que é escondido

- **Configurações:** a **Identidade da Clínica** aparece para toda a equipe com nome, logo e CNPJ, só para leitura; os campos, "Alterar logo" e Salvar só existem com `configuracoes.geral`, e "Ver endereços" com `configuracoes.unidades`. As demais abas exigem sua permissão (configurações → `configuracoes.geral`, unidades → `configuracoes.unidades`, horários → `configuracoes.horarios`, modelos → `configuracoes.modelos`, equipe e cargos → `equipe.view`, histórico → `auditoria.view`).
- **Atendimentos e detalhes do atendimento:** confirmar (`edit`), iniciar/continuar (`iniciar`), cancelar (`cancelar`), remarcar (`remarcar`), retorno (`create`), excluir (`delete`).
- **Calendário:** clicar na célula e "Criar agendamento" (`atendimentos.create`); "Adicionar bloqueio" e `?newBlock=1` (`agenda.bloqueios_manage`).
- **Atendimento em andamento:** abas por permissão (prontuário, anexos, termos, planejamento, procedimentos) e "Refinar com IA" (`prontuarios.refinar_ia`).
- **Paciente:** abas, Editar (`pacientes.edit`), Aplicar anamnese (`anamneses.edit` e `anamneses.view`), Continuar/Ver relatório (`atendimentos.iniciar`), Reabrir (`atendimentos.edit`), Excluir atendimento (`atendimentos.delete`).
- **Resumo:** cards de anamneses, atendimentos, pacientes e aniversariantes por permissão; retrospectiva por `retrospectiva.view`.
- **Busca da barra superior:** atalhos e pacientes recentes por permissão; a Lia só aparece com `lia.use` (`/v2/lia/access`). Sugestões financeiras da Lia exigem `lia.relatorios` e `financeiro.view`.
- **Assinatura:** menu do usuário, aba do perfil, alerta financeiro por WhatsApp do perfil, aviso de pagamento, consulta de status e o aviso "Período de Avaliação" do menu lateral por `assinatura.manage`.
- **Conta própria (qualquer membro logado, sem permissão de módulo):** Perfil (informações pessoais, Segurança com 2FA, passkeys e redefinição de senha, Experiências Conectadas, Dispositivos Conectados e E-mails/preferências de e-mail) e Ajuda. Só a aba **Armazenamento** do perfil e o medidor de uso do menu do usuário exigem `configuracoes.armazenamento` (`/storage/summary` também aceita `galeria.edit` e `prontuarios.anexos`, mas o detalhe só `configuracoes.armazenamento`).
- **Kits em Procedimentos:** “Produtos usados” e o atalho para os kits exigem `estoque.view`.
- **Módulos:** botões de criar em procedimentos, financeiro, estoque, marketing e workflows.
- **Preço de venda do catálogo:** aparece para quem vê o procedimento (lista de procedimentos, adicionar no atendimento, adicionar no orçamento), mesmo sem `financeiro.valores`. Custo, comissão, desconto, totais e pagamentos continuam ocultos, e sem a permissão os valores do procedimento não são editáveis. Helper: `src/utils/procedureCatalog.js`.

Se uma tela inteira fica sem nada, ela mostra um estado vazio explicando o motivo.

## Front atrasado

Se a API responder 403 `PERMISSION_DENIED` ou `PERMISSION_SCOPE_DENIED` (acesso revogado com a tela aberta, cache velho, aba esquecida, deep link), o interceptor:

1. mostra um aviso, no máximo um a cada 4 s: "Seu acesso a *Financeiro* foi alterado. Atualizamos sua tela.";
2. refaz a carga das permissões;
3. deixa menu e botões se ajustarem sozinhos;
4. se a tela atual ficou proibida, leva para a primeira permitida.

**Nenhuma tela pode pedir o que o membro não vê:** o 403 vira esse aviso sem nada ter mudado. Listas usadas por telas de outra área (pacientes, anamneses, atendimentos do paciente, kits, equipe e procedimentos) conferem `mayRequest(...)` na própria store e devolvem lista vazia, sem chamar a API. As chaves são as mesmas que a rota da API aceita.

Use `skipPermissionRefresh: true` na requisição para não disparar esse fluxo.

## Tela de gestão

- **Aba Cargos e Permissões** (Configurações → "Cargos e Permissões", `tabs/RolesSettings.vue`, exige `equipe.view`). Antes ficava dentro de Membros da Equipe; hoje é uma parte própria de [Configurações](configuracoes.md). Membros da Equipe mostra só equipe, convites e "Ajustar acessos".
- **Lista e detalhe** (`RolesManager.vue`): à esquerda, os cargos da clínica (nome, Modelo ou Personalizado, quantidade de membros e aviso de permissão que precisa de ajuste); **Novo cargo** fica no topo da janela. À direita, o cargo aberto com **Editar** e, nos três pontos, **Duplicar** e **Apagar**. Ao apagar um cargo em uso, a tela pede para onde vão os membros. O detalhe traz a descrição, a categoria, uma barra com o nível de cada área e a contagem por nível. Embaixo, as áreas agrupadas (`src/permissions/groups.ts`): cada linha mostra o nível (Acesso total, Parcial, Sem acesso) e, ao tocar, todas as ações com ícone de permitido ou não, mais o alcance quando é menor que "toda a clínica". "Como ler as cores" explica os níveis. Sem `equipe.manage_permissions`: sem Novo cargo, Duplicar e Apagar; o cargo abre em "Ver como este cargo", somente leitura. No celular, a lista e o cargo aberto aparecem um de cada vez.
- **Editor de cargo** (`RoleEditorDrawer.vue`): uma etapa, com menu ao lado (no celular, a área tocada toma a tela e **Todas as áreas** volta) e a contagem "N de M permissões ligadas" no topo. 1) **Dados do cargo**: nome, descrição, a opção **"Este cargo atende como médico"** (com as vagas que restam no plano), tipo (Recepção ou Gestão, só quando a opção está desligada) e "Começar de um modelo" ("Recepção enxuta", "Recepção e caixa" e os cargos da clínica; substitui as permissões atuais). 2) **Visão geral**: todas as áreas numa tela, cada cartão leva ao ajuste da área. 3) **Ajustar por área**: menu lateral com contador e cor por área, interruptor por ação, "Marcar área inteira" e, nas ações com alcance, um seletor "De quais registros?" que explica cada opção. A busca mostra as permissões de qualquer área. O que o próprio membro não tem fica desligado com cadeado e o motivo (anti-escalação), e o alcance respeita o teto dele. Erro de campo aparece no campo (volta para Dados do cargo). Conflito de edição mostra o aviso e "Carregar a versão atual". O owner é somente leitura.
- **Cargo de médico:** ligada, a opção conta cada pessoa do cargo como médico no plano. No plano de um médico (`basic`) ela não aparece. Sem vaga, o motivo da API aparece na própria opção. Iniciar e finalizar atendimento, escrever evolução, anexar no prontuário, refinar com IA e criar planejamento facial ficam com cadeado em cargo que não é de médico; desligar a opção tira esses acessos. Cargos antigos que já os tinham continuam, com um aviso na linha. Alcance "Só os próprios" em cargo que não atende mostra que a lista ficaria vazia. Regras em [Vagas do plano](../../api-clinic/docs/PERMISSOES.md#cargo-de-médico-e-vagas-do-plano).
- **Acessos do membro** (`MemberAccessDrawer.vue`, menu "Ajustar acessos"): cargo, unidades, exceção por permissão ("Como no cargo", "Liberar", "Bloquear") e o que a pessoa vê e faz. Membro que o ator não pode alterar (ele mesmo, o owner ou alguém com acesso igual ou maior) fica somente leitura com o motivo.
- **Convite:** o cargo vem da lista de cargos da clínica, inclusive os personalizados.
- **Histórico de atividades:** filtro "Permissões e cargos" e filtro por membro (o que a pessoa fez e o que foi feito com ela).

Todas as sidebars da gestão (editor de cargo, acessos do membro, duplicar e apagar cargo) usam o `StepDrawer` (veja [Sidebar com etapas](sidebar-etapas.md)), que já dá o espaçamento do corpo: o conteúdo não pode ter padding próprio nas bordas. Apenas componentes do Design System (`StepDrawer`, `FormInput`, `StyledSelect`, `StyledMultiSelect`, `Switch`, `AppButton`, `AppDropdownActions`, `AppEmptyState`), mobile-first.

## Permissões que dependem de outra

Algumas permissões não têm onde ser usadas sozinhas: "Preencher e enviar anamneses" sem "Ver anamneses" não abre tela nenhuma. As regras ficam em `PERMISSION_REQUIREMENTS` (`src/permissions/dependencies.ts`) e geram **aviso, sem impedir de salvar** nem mudar o que a API permite.

| Tipo | Quando | Correção |
|---|---|---|
| `missing` | Falta a permissão que abre a tela (ou parte dela, com `partial`) | Liga a que falta |
| `scope` | A ação vale para mais registros do que a pessoa vê | **Reduz a ação** ao alcance da visão; nunca amplia o que a pessoa vê |

- **Editor de cargo:** faixa amarela (`PermissionIssues.vue`) com cada conflito e "Corrigir tudo", ícone na área do menu lateral e aviso com botão na própria permissão.
- **Lista de cargos:** "N permissões precisam de ajuste" no cartão e a faixa no detalhe, com "Editar cargo".
- **Acessos do membro:** confere cargo e exceções juntos; "Corrigir tudo" desfaz o bloqueio ou libera a que falta. Alcance se ajusta no cargo.
- Só é corrigido o que quem edita pode conceder. O resto continua no aviso.

Permissão nova que só funciona com outra entra em `PERMISSION_REQUIREMENTS`. O teste garante que cargos modelo e modelos prontos não têm conflito.

## Testes

```bash
npm run test:permissions
npx vue-tsc --noEmit
```

- `permissions-store.spec.ts`: `can`/`canAny`/`canAll`, nada liberado antes da carga, falha de carga, troca de versão e `v-can` (elemento ausente do DOM e reativo).
- `permissions-router.spec.ts`: cobertura de `meta`, deny-by-default, redirecionamento, "Sem acesso", F5 aguardando carga, caso de referência (sem prontuários) e aba do paciente.
- `permissions-sidebar.spec.ts`: matriz cargo → itens, seção vazia some e plano por cima.
- `permissions-stale.spec.ts`: aviso com motivo, recarga, menu atualizado e redirecionamento.
- `permissions-management.spec.ts`: editor em etapas (áreas, alcance, busca, "começar de um modelo"), anti-escalação visível, erro no campo, conflito, owner somente leitura e exceções do membro.
- `permissions-doctor-role.spec.ts`: opção de médico, plano de um médico, falta de vaga, modelos prontos e contador.
- `permissions-dependencies.spec.ts`: regras de dependência, correção que não amplia a visão, modelos sem conflito, avisos no editor e nos acessos do membro, e listas que não são pedidas sem permissão.
- `permissions-roles-view.spec.ts`: todas as áreas do catálogo agrupadas, lista e detalhe de cargos com os botões junto da lista, modo leitura e legenda escondida.
- `permissions-clinic-identity.spec.ts`: identidade da clínica só para leitura sem permissão e editável com ela.
- `permissions-static.spec.ts`: paridade com o catálogo da API, varredura de `user.role`, guardas das telas-chave e acessibilidade básica.

Testes de outras telas que não tratam de RBAC usam `tests/helpers/permissions-mock.js` (tudo liberado; `permissionsMock.deny([...])` para negar).

## Verificação manual por cargo

Roteiro (executar com a API e o CRM no ar):

1. Entrar como owner, gerente, médico, recepcionista, um cargo customizado ("Médico restrito": agenda/atendimentos/pacientes/prontuários só os próprios, sem financeiro) e um membro com exceção.
2. Conferir o menu, as abas de Configurações, as abas do paciente e os botões listados acima.
3. Digitar na URL `/financeiro`, `/estoque`, `/pacientes/<id>/historico` e `/atendimentos/<id>/patient/<id>` sem a permissão: a tela redireciona sem mostrar o conteúdo.
4. Com a tela do membro aberta, o owner retira uma permissão: na próxima ação o menu se ajusta e aparece o aviso.

A execução desse roteiro fica registrada em [Verificação manual](#registro-da-verificação-manual).

### Registro da verificação manual

**22/12/2026**, API e CRM reais com banco em memória e dados fictícios, 37 telas por cargo: owner, gerente, recepção enxuta, "Médico restrito" (só os próprios), só caixa, e dois cargos com permissões incompletas. Rotas sem permissão redirecionaram, a API recusou as chamadas diretas e nenhuma tela mostrou aviso falso depois das correções. Também conferido: corrigir um cargo pelo aviso e o membro, com a tela aberta, passar a ver as áreas. Não coberto: exceção por membro e retirada de acesso com a tela aberta (só nos testes automáticos).

## Assinatura vencida e membro sem `assinatura.manage`

Só o owner gerencia a assinatura. Se a clínica não tem assinatura ativa e o membro não tem `assinatura.manage`, o `ClinicWizardView` mostra `SubscriptionOwnerOnly` ("peça ao proprietário") no lugar do checkout, com "Conferir de novo" e "Sair".
