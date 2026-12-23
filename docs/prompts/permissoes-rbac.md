# Prompt: Sistema de permissões por membro e por cargo

> Cole tudo abaixo da linha no agente que vai implementar. O prompt já traz o
> levantamento do estado atual do código, para o agente não precisar descobrir
> do zero. Antes de começar, o agente deve ler `crm-clinica/AGENTS.md` e seguir
> as regras de documentação, Design System e mensagens de erro de lá.

---

## Objetivo

Implementar um sistema de permissões (RBAC) no ClinicaAI em que o **dono da
clínica (owner)** e quem ele autorizar definam **o que cada cargo pode fazer** e
**ajustem exceções por membro da equipe**.

Regra central, inegociável: **o que a pessoa não pode acessar não pode nem
aparecer.** Item de menu, aba, card, botão, atalho, opção de dropdown, resultado
de busca, ação da Lia, notificação e rota: tudo some para quem não tem
permissão. Exemplo: quem não tem acesso a prontuários não vê o item
"Prontuário" no menu, não vê a aba de prontuário no paciente, não vê o botão
"Iniciar atendimento" e, se digitar a URL na mão, cai numa tela de acesso
negado. A API é a fonte da verdade: esconder na tela **nunca substitui** barrar
no backend.

## Requisitos obrigatórios (prevalecem sobre qualquer trecho abaixo)

### R1. Tudo é configurável pelo dono, nada é fixo no código
O dono da clínica define **tudo**: quais cargos existem, o que cada cargo faz e
o **alcance** de cada permissão. Nenhuma regra de negócio de acesso fica
"cravada" no código (nada de `if (role === 'medico')`). Os cargos padrão
(owner, gerente, médico, recepcionista) são apenas **modelos iniciais** que o
dono pode editar, duplicar ou apagar (exceto o owner).

- Cada permissão tem um **escopo** configurável, no mínimo:
  `none` (sem acesso) · `own` (só o que é dele: ex. médico vê só os próprios
  agendamentos/pacientes/prontuários) · `unit` (só das unidades dele) ·
  `all` (toda a clínica). Permissões que não fazem sentido com escopo
  (ex.: "convidar membro") são só liga/desliga.
- O escopo é aplicado **no backend, na query** (filtro por `doctor`, `author`,
  `unit` etc.), nunca só na tela. A definição de "o que é dele" por módulo
  (agendamento = médico responsável; prontuário = autor ou médico do
  atendimento; paciente = tem atendimento com ele) fica em uma tabela única de
  resolvedores de escopo por módulo, documentada e testada.
- Exemplo que precisa funcionar de ponta a ponta: o dono cria o cargo
  "Médico restrito" com `agenda.view = own`, `pacientes.view = own`,
  `financeiro.* = none`. Esse médico só vê os próprios agendamentos e
  pacientes, o menu Financeiro não existe para ele e a API devolve 403/vazio
  se ele tentar o resto.
- A tela de configuração permite montar isso sem programador: matriz módulo ×
  ação, com seletor de escopo por linha, presets (copiar de outro cargo) e
  resumo em linguagem natural do que o cargo pode ("Vê apenas os próprios
  agendamentos; não acessa financeiro").
- Os 4 antigos "padrões" do final deste documento deixam de ser regra e viram
  apenas os **valores iniciais dos cargos modelo**.

### R2. Implementação em TypeScript, na pasta v2
- **Backend**: todo o código novo vive em `api-clinic/src/v2/acesso/permissions/`,
  em **TypeScript** (`permissions.catalog.ts`, `permissions.resolver.ts`,
  `permissions.middleware.ts`, `permissions.scope.ts`, `models/`, `schemas/`
  em Zod, `controllers/`, `services/`, `permissions.routes.ts`), seguindo a
  estrutura dos módulos `v2/clinica/estoque` e `v2/financas/financeiro` e montado em
  `v2Router` no `app.js`. Tipos estritos, sem `any`; tipos de permissão
  derivados do catálogo (`as const`) para que o compilador acuse permissão
  inexistente. Scripts de migração e testes também em TS (`tsx --test`).
- O que já existe em JS (`auth.middleware.js`, `lia-permissions.service.js`,
  rotas v1) **não é reescrito**: ele passa a **consumir** o módulo v2 (ex.:
  re-export fino do middleware) para as rotas v1 e a compatibilidade sem
  prefixo também ficarem protegidas.
- **Frontend**: tudo novo em TypeScript (`<script setup lang="ts">`, `.ts`) e
  precisa passar em `vue-tsc --noEmit`. Cliente de API em `src/api/` consumindo
  `/v2/permissions`, store Pinia tipada, composable `usePermissions.ts`,
  directive `v-can` tipada, tipos do catálogo compartilhados/espelhados do
  backend.

### R3. Tratamento de erro completo, front e back, sempre com informação
Seguir as regras de "Tratamento de erros e mensagens ao usuário" do
`AGENTS.md`. Nunca mensagem genérica, nunca termo técnico na tela, nunca
usuário sem saber o que aconteceu e o que fazer.

- **Backend**: toda falha de permissão responde com `code` estável
  (`PERMISSION_DENIED`, `PERMISSION_SCOPE_DENIED`, `ROLE_NOT_FOUND`,
  `ROLE_IN_USE`, `ROLE_SYSTEM_PROTECTED`, `LAST_OWNER_PROTECTED`,
  `PRIVILEGE_ESCALATION`, `PERMISSION_UNKNOWN`, `MEMBER_NOT_FOUND`,
  `SELF_PERMISSION_CHANGE`, `VALIDATION_ERROR`…), `message` em português pronta
  para o usuário explicando **o que não foi feito, por quê e o próximo passo**
  ("Você não tem permissão para ver o financeiro. Peça ao responsável pela
  clínica para liberar este acesso."), e `field` quando houver campo afetado.
  Detalhe técnico (permissão exigida, rota, ids) só em log/Sentry/auditoria.
  Todos os `catch` cobertos (nenhuma exceção sobe crua), validação Zod com
  mensagens em português por campo, falha de banco/rede tratada com mensagem
  útil e `requestId`.
- **Frontend, defesa em profundidade**: o normal é o usuário nunca ver erro de
  permissão, porque o que ele não pode já não aparece. Mas se o front estiver
  **desatualizado** (permissão revogada com a tela aberta, cache velho, aba
  esquecida, deep link), um interceptor global do axios trata `403
  PERMISSION_DENIED` e `PERMISSION_SCOPE_DENIED`: (1) mostra aviso claro e
  amigável com o motivo ("Seu acesso a *Financeiro* foi alterado. Atualizamos
  sua tela."), (2) **refaz o fetch das permissões**, (3) re-renderiza menu/
  botões e, se a tela atual ficou proibida, leva para a primeira tela
  permitida. Erro de campo vai no campo; falha geral em toast; nunca botão
  carregando para sempre; nunca apagar o que o usuário digitou.
- Cobrir também: falha ao carregar permissões (tela de recuperação com "tentar
  novamente", sem montar conteúdo protegido), 401/sessão revogada, conflito de
  edição concorrente de cargo (duas pessoas editando; avisar e recarregar),
  tentativa de apagar cargo em uso (dizer **quantos membros** usam e como
  reatribuir), bloqueios anti-escalação com a explicação do motivo.
- Testes específicos para cada `code` e para cada mensagem (back e front),
  incluindo o cenário "front atrasado".

### R4. Tudo auditado
Seguir `api-clinic/docs/AUDITORIA.md` e `utils/audit-security.js`, sem dado
clínico nos logs. Registrar, com quem, quando, IP/`requestId`, antes/depois:
- criar, editar, duplicar, apagar cargo (diff de permissões e escopos);
- trocar cargo de membro, conceder/negar exceção, mudar escopo;
- convite com cargo, remoção de membro, desativação/reativação;
- tentativas **negadas** (rota, permissão exigida, usuário, escopo) com
  limitação de taxa para não inundar o log;
- acessos a dados sensíveis liberados por permissão (prontuário, financeiro,
  exportação) conforme a política já existente;
- mudança do próprio acesso, tentativas de escalação, migração/backfill;
- falha ao gravar auditoria **não pode passar em silêncio**: a mudança de
  permissão é revertida ou o erro é tratado e sinalizado (nunca alterar
  permissão sem trilha).
Incluir uma tela de consulta (Configurações → Auditoria, já existe
`AuditLog.vue`) com filtro por tipo "permissões" e por membro. Testes: cada
ação acima gera o registro esperado, sem dado clínico, e a falha de auditoria é
tratada.

---

## Levantamento do estado atual (já verificado no código)

### Stack
- **API** (`api-clinic`): Express 5 + Mongoose, JS e TS misturados (`src/api/*`
  em JS, `src/v2/*` em TS). Auth por JWT + `AuthSession` (revogação por `jti`).
  Testes com `node --test`, `jest` e `tsx --test` (pasta `tests/`).
- **Front** (`crm-clinica`): Vue 3 + Pinia + vue-router + Vitest (configs
  `vitest.*.config.js`, testes em `tests/*.spec.js`). Segue o Design System em
  `docs/Design System/`.

### Autorização hoje
- `User.role` é enum fixo: `owner | gerente | medico | recepcionista`
  (`api-clinic/src/api/users/users.model.js`).
- `User.permissions: [String]` **já existe** como override opcional do cargo,
  mas só a Lia usa (`api/lia/services/lia-permissions.service.js`, 7
  permissões: `patients.read`, `appointments.read|create|update|cancel`,
  `analytics.read`, `financial.read`, e `'*'` para owner). O comentário do
  arquivo diz que não existe catálogo global. Esse arquivo é o embrião, mas
  deve ser absorvido pelo novo catálogo.
- `middlewares/auth.middleware.js`: `isAuthenticated` (carrega o usuário
  completo a cada request, então permissões lidas do banco já nascem
  "frescas"), `requireClinic`, `requireSubscription`, `requireRoles(...)`. O
  `requireRoles` tem a mensagem fixa "gerenciar membros da equipe", que precisa
  ser generalizada.
- A grande maioria das rotas usa só `protect = [isAuthenticated,
  requireSubscription]`, ou seja, **qualquer membro logado acessa tudo**. São
  ~256 handlers em `src/api/*/*.routes.js` e `src/v2/*/*.routes.ts`.
- `requireRoles` só é usado em `employees.routes.js` (owner/gerente para
  convidar, remover, trocar cargo) e `audit-log.routes.js` (owner/gerente).
- Checagens de cargo soltas, "no braço", que devem migrar para o novo sistema:
  - `v2/clinica/units/units.routes.ts:26` (owner/medico/gerente)
  - `api/records/record-refinement.controller.js:134` (owner/gerente ou autor)
  - `api/schedule-blocks/schedule-block.controller.js:73,155,239` (médico só
    mexe nos próprios bloqueios)
  - `api/appointments/doctor-availability.service.js:90-94`
  - `api/lia/*` (tools declaram permissões próprias)
- Montagens sem `protect` no `app.js` que precisam de auditoria individual:
  `/employees`, `/budgets`, `/surveys`, `anamnesisResponseRoutes` e
  `consentTermRoutes` (ambos montados em `/`, misturam rotas públicas e
  privadas), `/clinics`, `/auth`, `/subscriptions`.
- **Todas as rotas estão montadas duas vezes**: em `/v1/...` e na
  "compatibilidade" sem prefixo (`app.js` ~linha 204+). A proteção tem de valer
  nos dois caminhos (ideal: aplicar na definição da rota, não na montagem).
- `/admin` é o painel interno da plataforma (outro sistema de auth). **Fora do
  escopo.**
- O endpoint de perfil/login devolve `role` (`auth.controller.js:546`,
  `v2/acesso/auth/auth.controller.ts:727`). Hoje não devolve permissões efetivas.

### Frontend hoje
- Menu em `components/layout/Sidebar.vue` (`sidebarSections`): **não filtra por
  cargo**, só por plano (`usePlanAccess`, `hasAccess('finance')` etc.). Itens:
  Resumo, Calendário, Atendimentos, Pacientes, Prontuário (Anamneses, Termos,
  Galeria), Procedimentos, Financeiro (Resumo, Receber, Pagar, Caixa),
  Marketing (Mensagens, Modelos, Conexão, Histórico), Workflows, Configurações,
  Suporte, Estoque (Visão geral, Produtos, Lotes, Movimentações, Kits).
- `router/dashboard.js`: rotas com `meta: { requiresAuth: true }`; só 3 rotas
  têm `feature` de plano. `router/index.js` `beforeEach` já faz
  auth/clínica/assinatura/plano. **É o lugar certo para o guard de permissão.**
- Rotas existentes (nomes): `calendario`, `resumo-dashboard`, `configuracoes`,
  `subscription`, `perfil`, `pacientes`, `novo-paciente`, `detalhes-paciente`
  (`:tab?`), `procedimentos`, `financeiro-*` (resumo/receber/pagar/caixa),
  `atendimentos`, `atendimento-em-andamento`, `marketing-*`, `workflows-*`,
  `workflow-editor`, `anamneses-list`, `termos-list`, `galeria-clinica`,
  `aniversariantes`, `estoque-*`, `ajuda`.
- Configurações (`views/pages/configuracoes/tabs/`): AnamnesisTemplates,
  AuditLog, ClinicConfigSettings, ConsentTermsTemplates, EmployeesSettings,
  GeneralSettings, UnitsSettings, WorkingHoursSettings.
- Checagens de cargo espalhadas (migrar para o novo sistema):
  `DefaultLayout.vue:43` (isOwner), `UserDropdown.vue:82` (assinatura só owner),
  `EmployeesSettings.vue:23` (`canManageTeam`), `UnitsSettings.vue:17`,
  `FinanceDashboardView.vue:68`, `ScheduleBlockModal.vue:63`,
  `CreateAppointmentModal.vue:227`, `LiaChatDrawer.vue:68`,
  `RetrospectiveOverlay.vue:49` (só owner), `ProfileModal.vue:52`.
- Pontos com botões de ação sensível que precisam de guarda: botões de iniciar
  atendimento (`AppointmentsView.vue`, `AppointmentDetailsModal.vue`,
  `calendario.vue`), prontuário (`InProgressAppointmentView.vue`,
  `RecordAttachments.vue`, refinar com IA), abas do paciente
  (`PatientDetailView.vue`), financeiro, estoque, marketing/workflows.

### Testes existentes que servem de modelo
- API: `tests/employees-invite.test.js`, `employees.invitation.test.js`,
  `audit-security.test.js`, `lia-tools.test.js`, `units.test.ts`.
- Front: `tests/auth-resilience-router.spec.js` (guard do router),
  `tests/lia-navigation.spec.js`, `tests/stock-table-list.spec.js`.

## O que construir

### 1. Modelo de dados
- **Catálogo de permissões** versionado em código (fonte única, em
  `api-clinic/src/v2/acesso/permissions/permissions.catalog.ts`), no formato
  `modulo.acao`, agrupado por módulo, com rótulo e descrição em português para a
  tela de configuração. Cobrir no mínimo, por módulo, `view`, `create`, `edit`,
  `delete` e ações especiais:
  - `agenda` (calendário, bloqueios de agenda: ver todos / só os próprios)
  - `atendimentos` (ver, **iniciar atendimento**, finalizar, cancelar, remarcar)
  - `pacientes` (ver lista, ver detalhe, criar, editar, excluir, exportar)
  - `prontuarios` (ver, criar/editar evolução, anexos, **refinar com IA**,
    assinar; separar "ver prontuário" de "ver dados cadastrais")
  - `anamneses`, `termos`, `galeria`, `planejamento_facial`, `orcamentos`
  - `procedimentos`
  - `financeiro` (resumo, receber, pagar, caixa; criar/editar/baixar/estornar;
    ver valores)
  - `estoque` (produtos, lotes, movimentações, kits, baixa)
  - `marketing` (mensagens, modelos, conexão WhatsApp, histórico), `workflows`
  - `equipe` (ver, convidar, remover, alterar cargo e permissões)
  - `configuracoes` (geral, horários, unidades, clínica), `auditoria`
  - `assinatura` (só owner por padrão), `retrospectiva`
  - `lia` (usar, e cada ferramenta dela mapeada para as permissões de módulo)
  - `relatorios`/`resumo` (painel, dados financeiros no painel)
- **Cargos (roles) por clínica**: nova coleção `ClinicRole`
  `{ clinic, key, name, description, permissions[], isSystem, createdBy }`.
  Os 4 cargos atuais viram **cargos de sistema** semeados por clínica
  (owner/gerente/medico/recepcionista) cujas permissões padrão **reproduzem o
  comportamento de hoje**, para não quebrar nenhuma clínica. O owner pode
  **criar cargos novos** (ex.: "Biomédica", "Financeiro") e editar os
  permitidos.
- **Override por membro**: manter `User.permissions` mas com semântica nova e
  explícita: `{ roleId, grant: [], deny: [] }` (ou campo equivalente).
  Permissão efetiva = `(permissões do cargo ∪ grant) − deny`. `deny` sempre
  vence. Migrar o uso atual de `User.permissions` (array simples, só Lia) sem
  perder dados.
- **Owner**: sempre `*`, não editável, não removível, não rebaixável. Impedir
  remover/rebaixar o último owner.
- Migração idempotente + `--dry-run` (padrão dos scripts em `api-clinic/scripts/`),
  com backfill de cargos de sistema por clínica e conversão dos usuários atuais.

### 2. Backend (a fonte da verdade)
- Middleware novo `requirePermission(...perms)` (e `requireAnyPermission`) em
  `v2/acesso/permissions/permissions.middleware.ts` (TS, ver R2; o
  `auth.middleware.js` apenas o reexporta), calculando as permissões efetivas a partir do usuário
  carregado em `isAuthenticated`. Resposta 403 com mensagem em português
  específica ("Você não tem permissão para ver o financeiro") e `code`
  estável (`PERMISSION_DENIED`) + a permissão exigida no log (nunca na tela).
  Manter `requireRoles` por compatibilidade, mas migrar os usos e generalizar
  a mensagem.
- **Cada um dos ~256 handlers recebe uma permissão declarada.** Nada de "rota
  sem dono": falha por padrão (deny-by-default). Rotas intencionalmente
  públicas ficam em uma allowlist explícita e testada (login, convite por
  token, anamnese/termo públicos por token, callbacks HMAC).
- Escopo de dados, não só de rota: o escopo configurado (`own/unit/all`, ver
  R1) filtra a query no serviço via resolvedor de escopo por módulo, inclusive
  em acesso direto por id (404/403 sem confirmar que o registro existe).
- Respostas não podem **vazar** o que a pessoa não pode ver: campos financeiros
  (valores, custos, comissões) removidos do payload quando falta a permissão;
  busca global, `summary`, notificações e exportações respeitam o mesmo filtro.
- Anti-escalação de privilégio: ninguém concede ou cria cargo com permissão que
  ele mesmo não tem; só quem tem `equipe.manage_permissions` edita cargos;
  gerente não edita owner nem outro gerente por padrão; edição do próprio
  cargo/permissão bloqueada.
- Revogação imediata: como o usuário é recarregado a cada request, mudança de
  permissão vale na próxima chamada. Garantir isso com teste e emitir evento
  (socket/`/auth/me` refetch) para a UI do membro se atualizar sem relogar.
- **Lia**: substituir `ROLE_PERMISSIONS` por consulta ao catálogo; cada tool
  declara a permissão de módulo; a Lia nunca executa nem **sugere/menciona**
  ação fora da permissão do usuário. Seguir as regras de `AGENTS.md` (identidade
  e permissões só do contexto autenticado, nunca do modelo/frontend).
- Auditoria: toda criação/edição/remoção de cargo e toda mudança de permissão
  de membro gera log (quem, quem foi afetado, antes/depois) usando o padrão de
  `docs/AUDITORIA.md` (sem dados clínicos nos logs). Tentativas negadas
  relevantes (ex.: acesso a prontuário) também são auditadas.
- Endpoints: `GET /permissions/catalog`, `GET /permissions/me` (efetivas),
  CRUD `/roles`, `PUT /employees/:id/permissions`, protegidos por
  `equipe.manage_permissions`.
- O payload de login/`/auth/me` (v1 e v2) passa a devolver `permissions`
  efetivas (lista plana) + `role`.

### 3. Frontend (nada que não pode, aparece)
- Store Pinia (`auth`) expõe `can(perm)`, `canAny([...])`, `canAll([...])`,
  alimentada pelo `permissions` do `/auth/me`; atualizada em refetch/evento.
- **Directive `v-can`** e composable `usePermissions()` que **removem o
  elemento do DOM** (não `display:none`, não `disabled`). Para a regra
  "nem aparecer", `disabled` e CSS não valem.
- **Sidebar**: filtrar itens e subitens por permissão; seção cujos itens todos
  sumiram **some inteira** (ex.: sem permissão de estoque, a seção "Operações"
  não existe). Combinar com o filtro de plano existente (`hasAccess`), sem
  substituí-lo.
- **Router**: `meta.permission` (ou `permissionsAny`) em todas as rotas em
  `router/dashboard.js`; guard no `beforeEach` depois do bloco de
  assinatura/plano. Sem permissão: redirecionar para a primeira tela
  permitida (ou uma tela "Sem acesso" amigável, que não revela o que existe
  ali). Rota sem `meta.permission` e não pública deve falhar o teste (deny
  by default). Rotas com parâmetro de aba (`pacientes/:id/:tab?`) validam a
  aba contra a permissão e caem na primeira aba permitida.
- Esconder, por permissão: abas do paciente (prontuário, galeria, financeiro do
  paciente, termos, anamneses, planejamento), botões de ação (iniciar
  atendimento, finalizar, cancelar, excluir, exportar, refinar com IA), itens
  de dropdown (`AppDropdownActions`), cards do dashboard/resumo (financeiro,
  retrospectiva), abas de Configurações, atalhos do Calendário (clicar na
  célula para criar atendimento), quick actions e resultados da busca global e
  da Lia. Se uma tela inteira fica sem nada, mostrar estado vazio amigável
  (`docs/estados-vazios.md`).
- Substituir **todas** as checagens soltas de `role` listadas no levantamento
  por `can(...)`. Depois disso, `grep "user?.role"` no front só pode restar em
  exibição de rótulo.
- Tela de gestão (em Configurações → Equipe): lista de cargos, criar/editar
  cargo com matriz de permissões agrupada por módulo (com busca e "marcar
  módulo todo"), e por membro: cargo + exceções (concede/nega) com um resumo
  claro do que a pessoa **vê e faz**. Pré-visualização "ver como este cargo"
  (somente leitura) é desejável. Usar apenas componentes do Design System
  (`Switch`, `StyledSelect`, `SideDrawer`, `AppTableList` etc.), mobile-first;
  nada de input nativo. Erros de campo no próprio campo; mensagens amigáveis em
  português explicando o porquê (regras do `AGENTS.md`).
- Estados de loading: enquanto as permissões não carregaram, **não renderizar**
  itens protegidos (evita flash de conteúdo proibido).

## Testes (parte obrigatória, não opcional)

A entrega só está pronta com os testes abaixo passando, em `api-clinic` e
`crm-clinica`. Criar scripts `test:permissions` nos dois `package.json`
(config Vitest dedicada no front, como as outras `vitest.*.config.js`).

### API
1. **Unidade do resolvedor**: permissão efetiva = cargo ∪ grant − deny; deny
   vence; `*` do owner; usuário sem cargo = nada; permissão inexistente no
   catálogo é rejeitada; cargo customizado; migração do array legado.
2. **Teste de cobertura de rotas (o mais importante)**: percorrer a árvore de
   rotas registrada (`app._router`/stack, v1, v2 e as montagens sem prefixo) e
   **falhar se qualquer rota não pública não declarar permissão**. A allowlist
   de rotas públicas é explícita e comentada. Impede que alguém crie rota nova
   esquecendo a permissão.
3. **Matriz cargo × endpoint**: para cada cargo de sistema + cargo customizado
   + membro com override, bater em **cada endpoint** (supertest +
   `mongodb-memory-server`, já nas dependências) e conferir 200/201 vs 403
   exatamente como a matriz esperada (gerada do catálogo, não escrita à mão
   duas vezes).
4. **Escopo de dados configurável**: para cada módulo e cada escopo
   (`none/own/unit/all`), verificar listagem, busca, contagens, exportação e
   acesso direto por id. Ex.: cargo com `agenda.view = own` não lista
   atendimentos de outro médico nem por id (404/403, sem confirmar
   existência); trocar o escopo do cargo muda o resultado na próxima chamada.
   Testar também que o dono consegue montar o cargo "Médico restrito" do R1 e
   que o resultado é o esperado de ponta a ponta.
4b. **Erros (R3)**: cada `code` retorna mensagem em português, sem termo
    técnico, com próximo passo; nenhuma exceção sobe crua; Zod devolve `field`.
4c. **Auditoria (R4)**: cada ação auditável gera registro; falha ao gravar
    auditoria não deixa a permissão mudar em silêncio.
5. **Sem vazamento**: sem `financeiro.view`, payloads de paciente, resumo e
   atendimentos não trazem valores; busca e exportação filtram.
6. **Isolamento entre clínicas**: cargo/permissão de uma clínica nunca vale em
   outra; IDs de cargo de outra clínica são rejeitados.
7. **Anti-escalação**: não concede o que não tem; gerente não edita owner;
   ninguém edita a própria permissão; último owner não pode ser removido;
   cargo de sistema não pode ser excluído; cargo em uso não pode ser excluído
   sem reatribuição.
8. **Revogação imediata**: remover permissão e a próxima requisição com o
   mesmo token já retorna 403; membro desativado continua 403.
9. **Lia**: cada tool respeita a permissão; sem a permissão a Lia recusa e não
   executa nem lista a ação; `userId/clinicId/permissions` nunca vêm de
   argumento. Rodar `npm run test:lia` completo.
10. **Auditoria**: mudança de cargo/permissão e acesso negado geram registro
    sem dado clínico.
11. **Migração**: dry-run não escreve; execução é idempotente; usuários atuais
    mantêm exatamente o acesso que tinham.
12. **Regressão**: rodar as suítes existentes (`test:employees`, `test:audit`,
    `test:units`, `test`, `test:lia`) sem quebrar.

### Frontend (Vitest + @vue/test-utils)
1. `can/canAny/canAll` e a directive `v-can` (elemento **ausente do DOM**, não
   só oculto; reage a mudança de permissão em tempo real).
2. **Sidebar** por cargo: matriz cargo → itens visíveis esperados; seção vazia
   some; combinação com filtro de plano.
3. **Router guard**: para cada rota, com e sem permissão (redirect correto,
   sem "flash" da tela, rota desconhecida/aba sem permissão, deep link por URL,
   F5 com permissões ainda carregando). Teste de cobertura: toda rota não
   pública em `dashboard.js` tem `meta.permission`.
4. **Telas-chave** (paciente, atendimentos, calendário, resumo, financeiro,
   estoque, configurações): sem permissão, os botões/abas/ações listados no
   levantamento **não existem**. Caso de referência obrigatório: cargo sem
   `prontuarios.*` não vê menu Prontuário, aba de prontuário, botão Iniciar
   atendimento nem Refinar com IA, e `/atendimentos/:id/patient/:id` redireciona.
5. **Tela de gestão**: criar/editar cargo, matriz por módulo, exceção por
   membro, bloqueios anti-escalação visíveis e mensagens de erro no campo.
6. **Atualização ao vivo e "front atrasado"**: owner altera permissão e a UI
   do membro se ajusta sem relogar; se o membro ainda clicar num botão antigo e
   a API devolver 403, o interceptor mostra a mensagem amigável com o motivo,
   refaz o fetch das permissões e atualiza menu/botões/rota. Também testar
   falha ao carregar permissões (tela de recuperação) e conflito de edição.
6b. `vue-tsc --noEmit` limpo; nenhum `any` nos arquivos novos.
7. **Varredura estática** (teste que lê os `.vue`): proibir `user?.role ===`
   fora de exibição de rótulo, para ninguém voltar ao padrão antigo.
8. Acessibilidade básica da tela de permissões (rótulos, foco, teclado).

### Manual/e2e (descrever no doc, executar ao final)
Entrar com cada cargo (owner, gerente, médico, recepcionista, cargo custom e
membro com exceção) e percorrer o app conferindo que nada proibido aparece e
que a URL digitada à mão é barrada. Registrar o resultado.

## Documentação (regra do AGENTS.md: na mesma entrega)
- Novo `api-clinic/docs/PERMISSOES.md` (catálogo, modelo, middleware, escopo de
  dados, migração, como testar, como adicionar uma permissão nova) e
  `crm-clinica/docs/permissoes.md` (UI, `v-can`, guard, tela de gestão).
- Linkar os dois no `AGENTS.md` e atualizar `docs/lia/`, `AUDITORIA.md`,
  `autenticacao.md` e a doc de equipe/convite.
- Atualizar `AGENTS.md` com a regra para o futuro: **toda rota/tela/botão novo
  precisa declarar permissão** e o teste de cobertura falha se não declarar.

## Ordem sugerida de execução
1. Catálogo + resolvedor + modelos + migração (com testes de unidade).
2. `requirePermission` + teste de cobertura de rotas (vai falhar listando todas
   as rotas sem permissão: use a lista como checklist) → proteger módulo por
   módulo, começando por prontuários, financeiro, equipe e estoque.
3. Payload de auth + store `can` + `v-can` + guard + sidebar.
4. Esconder botões/abas/ações por tela; migrar as checagens soltas de `role`.
5. Tela de gestão de cargos e permissões + auditoria + anti-escalação.
6. Lia.
7. Matriz de testes completa, regressão, docs, verificação manual por cargo.

## Decisões fechadas
- Cargos personalizáveis por clínica: **sim, e tudo configurável pelo dono**
  (ver R1). Os 4 cargos atuais são só modelos iniciais editáveis.
- Escopo "só os próprios" **configurável por permissão** (`none/own/unit/all`),
  não fixo por cargo.
- Gerente gerenciar permissões: **só se o owner conceder**
  (`equipe.manage_permissions`); por padrão só o owner.
- Plano da clínica (basic/premium/enterprise) continua limitando módulos por
  cima: **plano e permissão se somam** (precisa dos dois).
- Código novo em **TypeScript na v2** (R2), erros sempre informativos (R3),
  tudo auditado (R4).

## Definição de pronto
Teste de cobertura de rotas verde, matriz cargo × endpoint verde, nenhuma
checagem solta de `role` no front, suítes antigas sem regressão, docs
atualizadas e verificação manual por cargo registrada. Ao final, informe o que
foi testado, o que não foi e qualquer rota que ficou propositalmente pública.
