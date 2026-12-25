# Instrucoes para agentes

## Permissões (cargos e acessos)

Antes de criar ou alterar rota, tela, botão, aba, item de menu ou ferramenta da Lia, leia
[api-clinic/docs/PERMISSOES.md](../api-clinic/docs/PERMISSOES.md) (catálogo, alcance, middleware, erros,
auditoria e migração) e [docs/permissoes.md](docs/permissoes.md) (store, `v-can`, guard, menu e tela de gestão).

Regras obrigatórias:

- **Toda rota nova da API declara permissão** (`requirePermission`, `requireAnyPermission`) ou entra,
  com motivo, na allowlist de rotas públicas/"qualquer membro". O teste
  `tests/permissions.routes-coverage.test.ts` falha se não declarar.
- **Toda rota nova do CRM declara `meta.permission`** (ou `permissionsAny`/`anyMember`). O teste
  `tests/permissions-router.spec.ts` falha se não declarar.
- **Todo botão, aba, card ou item de menu novo** que leva a uma ação protegida usa `can(...)`/`v-can`
  para **não existir no DOM** sem permissão. `disabled`/`v-show`/CSS não valem.
- Nunca decida acesso por `user.role` (é só a categoria profissional). Use o catálogo.
- Esconder na tela nunca substitui barrar na API. Dados com alcance (`own`/`unit`) são filtrados na consulta.
- Permissão nova: catálogo da API + espelho em `crm-clinica/src/permissions/catalog.ts` + cargos modelo + docs.
- Rode `npm run test:permissions` na API e no CRM.

## Módulos novos só na v2 (obrigatório)

Todo módulo novo usa só a v2, na API e no CRM. Siga
[Criar um módulo novo](../api-clinic/docs/ESTRUTURA_V2.md#criar-um-módulo-novo) e o
[Padrão da v2](../api-clinic/docs/PADRAO_V2.md).

- **Nunca** crie módulo, rota ou coleção nova na v1 (`api-clinic/src/api`, `src/admin`, `/v1` ou raiz).
- No CRM, `src/api/<módulo>.js` chama sempre `/v2/...` por extenso: sem o prefixo, o pedido vai para a `/v1`.
  Leia `data` e `error` do formato padrão da v2.
- **Sem testes não está pronto.** API e CRM ganham testes do módulo na mesma entrega, incluídos em um script
  `test:*` do `package.json` de cada projeto.

## Onde fica cada módulo da API v2

Consulte [Estrutura da v2](../api-clinic/docs/ESTRUTURA_V2.md) para achar a pasta de cada recurso em `api-clinic/src/v2`.

## Tutoriais e Central de Ajuda

Antes de alterar a biblioteca, catálogo de aulas, links YouTube, player ou progresso,
leia [docs/tutoriais.md](docs/tutoriais.md). Aulas ficam em `/ajuda`, dentro das
guardas existentes. Use o player nativo e as URLs temporárias da API; não crie
iframe ou assinatura de chave arbitrária. Para envio em lote e infraestrutura,
leia [API — tutoriais](../api-clinic/docs/TUTORIALS.md).
Atualize a documentação e rode `npm run test:tutorials` e `npm run build`.

## Migração V1 → V2 (multiagente)

O frontend migra junto de cada módulo da API: ao trocar um client para `/v2`,
atualize stores/componentes consumidores na mesma entrega e rode os testes da
área. A coordenação multiagente, o isolamento de arquivos e os arquivos
reservados ao coordenador estão em
[../api-agendadoutor/docs/migracao/MIGRATION_PARALLEL_PLAN.md](../api-agendadoutor/docs/migracao/MIGRATION_PARALLEL_PLAN.md)
e nas seções de migração dos módulos já migrados (pacientes, prontuário).

- **Nunca edite** sem verificar `git status` antes: há trabalho concorrente
  (WebAuthn/perfil/email). Não sobrescreva nem reverta alterações alheias.
- **Arquivos do coordenador** (não edite como executor): `src/router/index.js`,
  `src/api/index.js` (interceptor Axios que prefixa `/v1`), `package.json`,
  lockfiles e os documentos centrais em `api-agendadoutor/docs/migracao/`.
  Reporte as mudanças necessárias.
- **Contrato na fronteira**: a V2 devolve envelope canônico; normalize em
  `src/api/<modulo>.js` (desembrulhar `data`, converter erro para o formato
  cru que stores/telas já consomem) — padrão de `patients.js`/`records.js`.
  Exceções com contrato próprio (ex.: atendimento `{code, message, action}`)
  são preservadas integralmente.
- **Preserve o visual** (Design System abaixo): migração não é redesign.
  Erros de formulário vão no campo; tela nunca mostra termo técnico.

## E-mail e recuperação de senha

Consulte [Recuperação por e-mail](docs/recuperacao-senha.md),
[serviço Resend da API](../api-clinic/docs/EMAIL.md) e
[Preferências de e-mail](docs/preferencias-email.md) (aba E-mails do perfil).
Login e Perfil → Segurança enviam e-mail + código na redefinição. Nunca exponha
a chave do Resend em variáveis VITE nem volte a buscar códigos globalmente sem
identificar a conta.

## Unidades de atendimento

Consulte [api-clinic/docs/UNIDADES_ATENDIMENTO.md](../api-clinic/docs/UNIDADES_ATENDIMENTO.md)
para cadastro v2, seleção no atendimento, endereço do WhatsApp, auditoria e migração.

Consulte as instrucoes gerais de auditoria em [api-clinic/docs/AUDITORIA.md](../api-clinic/docs/AUDITORIA.md).

## Login com provedores externos (Google e futuros)

Antes de alterar login social, vinculo de contas, senha de contas criadas por provedor ou a bolinha de seguranca do perfil, leia [api-clinic/docs/auth/OAUTH_PROVEDORES.md](../api-clinic/docs/auth/OAUTH_PROVEDORES.md) (backend, seguranca, erros, auditoria, variaveis dev/prod) e [docs/auth/LOGIN_SOCIAL.md](docs/auth/LOGIN_SOCIAL.md) (componentes e contratos do frontend). Rode `npm run test:oauth` no CRM e na API.

## Chaves de acesso (Passkey / WebAuthn)

Antes de alterar login por chave de acesso, criacao/renomeacao/remocao de chaves, confirmacao de
identidade por biometria (reauth) ou o cartao "Chaves de acesso" do perfil, leia
[WEBAUTHN_PASSKEYS.md](../api-clinic/docs/auth/WEBAUTHN_PASSKEYS.md) (backend, seguranca,
variaveis, erros, auditoria) e [docs/auth/PASSKEYS.md](docs/auth/PASSKEYS.md) (frontend). Rode
`npm run test:webauthn` no CRM e na API.

## Verificação em duas etapas (2FA / TOTP)

Antes de alterar o 2FA por aplicativo autenticador, dispositivos confiáveis, recuperação de conta
ou o painel de reforço de identidade (StepUpPanel), leia
[TWO_FACTOR.md](../api-clinic/docs/auth/TWO_FACTOR.md) (backend: política adaptativa,
níveis de reforço, janela de recuperação, variáveis, auditoria) e
[docs/auth/TWO_FACTOR.md](docs/auth/TWO_FACTOR.md) (frontend). Rode `npm run test:twofactor` no
CRM e na API.

## Modal de segurança (2FA, chave de acesso, senha)

O Perfil → Segurança usa um único modal (`SecurityModal`). Antes de alterar, leia
[docs/security-modal.md](docs/security-modal.md). Rode `npm run test:security-modal`.

## Documentacao obrigatoria e sincronizada

Toda criacao, alteracao, atualizacao ou remocao de codigo, configuracao, modelo de dados, rota, contrato de API, fluxo, regra de negocio, interface, integracao ou teste deve incluir, na mesma entrega, a revisao e a atualizacao da documentacao relacionada.

Regras obrigatorias:

- Antes de editar, localize a documentacao existente do modulo e use-a como contexto.
- Depois de editar, atualize os arquivos em `docs/` que descrevem o comportamento afetado. Nunca deixe para uma tarefa futura.
- Se o recurso ainda nao possuir documentacao, crie uma pasta ou arquivo no diretorio `docs/` do projeto responsavel por ele.
- Documente o estado final que realmente ficou implementado: funcionamento, contratos, configuracao, seguranca, permissoes, limitacoes e forma de testar, conforme aplicavel.
- Remova ou corrija instrucoes, exemplos, rotas e limitacoes que ficaram obsoletos. Nao mantenha duas fontes concorrentes para o mesmo assunto; use um documento canonico e links de compatibilidade quando necessario.
- Para um novo subsistema relevante, adicione neste `AGENTS.md` um link para o ponto de entrada da documentacao correspondente.
- Considere a atualizacao documental parte da definicao de pronto. Uma alteracao nao esta concluida enquanto codigo, testes e documentacao estiverem divergentes.
- Na verificacao final, confira os links Markdown e procure referencias aos nomes ou caminhos antigos que foram alterados.

## Manutencao da Lia

Antes de alterar qualquer parte da Lia, leia [api-clinic/docs/LIA.md](../api-clinic/docs/LIA.md). Ele e o ponto de entrada para a arquitetura, fluxos, ferramentas, seguranca, frontend, testes e limitacoes conhecidas.

Regras obrigatorias ao trabalhar na Lia:

- Preserve o isolamento por `clinicId` e `userId` em conversas, mensagens e acoes.
- Nunca aceite `clinicId`, `userId`, permissoes ou identidade como argumento produzido pelo modelo ou enviado pelo frontend. Esses valores pertencem ao contexto autenticado do backend.
- Toda ferramenta deve estar registrada explicitamente, validar entrada com Zod e declarar permissoes.
- Toda escrita com efeito de negocio deve gerar uma `LiaAction` e exigir confirmacao visual antes de executar.
- Criacao, remarcacao e cancelamento de atendimento devem continuar idempotentes, auditaveis e revalidar permissoes e disponibilidade na confirmacao.
- Nunca exponha IDs internos no texto apresentado ao usuario.
- Atualize `api-clinic/docs/LIA.md` (e [Permissões](../api-clinic/docs/PERMISSOES.md#lia) quando mexer em permissão) na mesma mudanca sempre que alterar comportamento, ferramenta, permissao, estado, prompt, rota, modelo de dados ou componente da Lia.
- Execute `npm run test:lia` em `api-clinic` depois de qualquer mudanca na Lia.

## Regra de tratamento de erros em formularios

Quando um erro de validacao local ou retornado pela API estiver associado a um campo especifico, exiba a mensagem diretamente no input correspondente, usando seu estado visual de erro. Nao use toast para erros que o usuario pode corrigir no proprio formulario, como campo obrigatorio, formato invalido, valor duplicado ou e-mail ja cadastrado. Limpe o erro do campo quando o usuario voltar a edita-lo. Reserve toast para falhas gerais sem campo correspondente e para feedback global de sucesso ou informacao.

## Tratamento de erros e mensagens ao usuário

Regras obrigatórias em toda mudança de frontend ou de API que o usuário veja.
O guia completo, com exemplos, está em
[Mensagens de erro](docs/Design%20System/acessibilidade.md#mensagens-de-erro).

- **Sempre verifique o tratamento de erros.** Toda chamada à API, validação,
  upload e ação assíncrona precisa de estado de erro visível. Nunca falhe em
  silêncio, nunca deixe um botão carregando para sempre e nunca apague o que o
  usuário digitou.
- **Mensagem amigável que explica o porquê.** Diga o que não foi feito, o
  motivo e o próximo passo: "Não foi possível agendar porque a Dra. Ana já tem
  um atendimento às 10:30. Escolha outro horário."
- **Nunca use termos técnicos na tela.** Nada de status HTTP, `500`, `timeout`,
  `network error`, `token`, `payload`, `undefined`, stack trace, nome de campo
  do banco ou ID interno. O detalhe técnico vai para log ou Sentry.
- **Nunca use mensagens genéricas.** Proibido "Erro ao processar", "Ocorreu um
  erro", "Algo deu errado", "Erro inesperado" e "Falha na requisição".
- **A API devolve o motivo.** Respostas de erro da `api-clinic` trazem uma
  mensagem em português pronta para o usuário (e, quando houver, o campo
  afetado), para o frontend não precisar inventar texto genérico.
- Ao revisar ou criar um fluxo, confira os casos de erro esperados (validação,
  conflito, permissão, limite do plano, conexão) e a mensagem de cada um.

## Retrospectiva anual

A Retrospectiva (stories do ano para o dono) está documentada em
[docs/retrospectiva.md](docs/retrospectiva.md). Todo o visual do ano fica em
`src/features/retrospective/designs/<designKey>/`; nada fora dessa pasta conhece o layout.

## Regras de layout do frontend

Antes de alterar interfaces, consulte [docs/regras-layout.md](docs/regras-layout.md).

Para superfícies, bordas, raios, sombras, grid, espaçamento, tipografia,
ícones, gráficos, estados de formulário e animações, use o
[Design System](docs/Design%20System/README.md), os tokens
`--ds-*` de `src/assets/css/tokens.css` e as classes de
`src/assets/css/motion.css` (celebração de conclusão em
[Animações](docs/Design%20System/animacoes.md)).

### Regras do Design System para agentes

- **Use sempre componentes que já existem.** Antes de escrever HTML ou CSS,
  procure em `src/components/global`, `src/components/ui`
  e em [Componentes compartilhados](docs/componentes-compartilhados.md).
  Se nenhum servir, estenda o existente com uma prop em vez de criar outro.
- **Controles na mesma linha são idênticos.** Altura, raio, borda e fundo de
  campos, selects, buscas, período e botões vêm de
  [Controles](docs/Design%20System/controles.md) (`.ds-control`, tokens
  `--ds-control-*`, `--ds-radius-control`). Busca é sempre `AppSearchInput`;
  botão ao lado de campo é `AppButton size="lg"`. Nunca iguale à mão com
  `:deep()` nem copie hex de borda, fundo ou foco para o CSS da tela.
- **Nunca escreva cor em hex em tela ou componente.** Use os tokens de
  [palette.css](src/assets/css/palette.css) e `tokens.css` (veja
  [Cores](docs/Design%20System/cores.md#paleta-primitiva)); precisando de um valor
  novo, nomeie-o na paleta. Rode `npm run test:design-system`.
- **Nenhum campo pode ser input, select ou textarea nativo.** Use `FormInput`,
  `PasswordInput`, `CurrencyInput`, `PhoneInputWithDDI`, `StyledSelect`,
  `SearchableSelect`, `StyledMultiSelect`, `Switch` e os demais listados em
  [Formulários](docs/Design%20System/formularios.md).
- **Textos longos crescem sozinhos.** Textarea com o visual do `FormInput`,
  `resize: none` e altura automática; a pessoa nunca redimensiona o campo.
- **Preserve os componentes base.** Não altere o visual de `AppButton`,
  `FormInput`, `StyledSelect`, `Switch`, da sidebar nem da tabela de
  `AppTableList` (avatar com a inicial azul sobre fundo azul claro) sem pedido
  explícito.
- **Mudanças no Design System são aplicadas direto.** Sempre que o usuário
  pedir para mudar algo do Design System, ou disser no pedido que não gosta de
  algo que ele cobre (cor, sombra, borda, raio, espaçamento, botão, campo,
  tabela, animação, texto etc.), identifique isso e atualize o Design System
  sozinho, na mesma entrega, sem perguntar: o documento em
  `docs/Design System/`, os tokens em `tokens.css` ou `motion.css`
  quando aplicável, a [vitrine](docs/Design%20System/vitrine.html)
  e a tabela de [decisões](docs/Design%20System/referencias.md#decisões).
  Ao final, diga em uma ou duas frases o que mudou no Design System.

Para criar ou alterar estados vazios, siga [docs/estados-vazios.md](docs/estados-vazios.md), incluindo SVG, centralização, cores e checklist.

## Sidebar de navegação (menu principal)

O menu tem duas áreas, Clínica e CRM (`src/components/layout/AppMenu.vue`): item novo em
`sidebarSections.ts` precisa de `area`. Veja [Menu em duas áreas](docs/Design%20System/componentes.md#menu-em-duas-areas).
A sidebar principal (`src/components/layout/Sidebar.vue`) está descrita em
[Componentes → Sidebar](docs/Design%20System/componentes.md#sidebar), incluindo o
[submenu flutuante da barra recolhida](docs/Design%20System/componentes.md#submenu-flutuante-sidebar-recolhida).
Rode `npm run test:sidebar`; para ver no navegador, `npm run dev:sidebar-preview`.

## Sidebars com etapas (obrigatório)

Toda sidebar usa o componente `StepDrawer`, com uma ou mais etapas (uma etapa só esconde as barras)
(`src/components/global/StepDrawer.vue`). **Nunca** monte à mão o cabeçalho, as
barras de etapa, o botão de fechar ou o rodapé de uma sidebar, nem use `<SideDrawer>` direto numa tela (só o `StepDrawer` o usa): foi
isso que deixou as sidebars diferentes entre si. Consulte
[docs/sidebar-etapas.md](docs/sidebar-etapas.md) (contrato, props, botões do meio,
telas que usam) e o [modelo visual aprovado](docs/Design%20System/modelo-sidebar-etapas.html).
Rode `npm run test:step-drawer`.

Regras fixas do padrão:

- **Título sem ícone**, com subtítulo cinza. Informação opcional à direita (slot `aside`).
- **Botão de fechar:** na web só o círculo de fora do `SideDrawer`; o X de dentro do
  cabeçalho existe **somente no celular** (até 768px). Nunca os dois, nunca um X próprio.
- **Etapas em barras** de 4px (verde concluída, azul atual, cinza futura), não bolinhas.
  Etapa futura não é clicável; avançar é pelo Continuar.
- **Rodapé:** Voltar (Cancelar na etapa 1) na ponta esquerda e Continuar (ação final na
  última etapa) na ponta direita. Botões extras vão **no meio**, de 0 a 2, pelo slot
  `footer-middle` com `StepDrawerAction`, sempre com ícone, nome e nome curto para o celular.
- Falha de envio vai na prop `error` (faixa vermelha acima dos botões), nunca em toast.
- Ao mudar o padrão, altere na mesma entrega o `StepDrawer`, o modelo HTML e o documento.

## Chat do WhatsApp (balão e Marketing → Chat)

Implementado (balão `ChatWidget`, rota `marketing/chat`, store `src/stores/chat.js`,
componentes em `src/features/chat/`). Funcionamento, eventos, permissões, desempenho e
limitações em [docs/chat-whatsapp.md](docs/chat-whatsapp.md); prompt das telas em
[docs/chat-whatsapp-prompt-design.md](docs/chat-whatsapp-prompt-design.md);
API em [api-clinic/docs/chat/README.md](../api-clinic/docs/chat/README.md).
Tela de depuração (só dono) em [docs/chat-whatsapp-debug.md](docs/chat-whatsapp-debug.md).
Cores de tag vêm de `colorKey` mapeado para tokens, nunca hex. URLs de mídia só em
memória. Rode `npm run test:chat`.

## Whatszu local

A tela Mensagens Automáticas (o que sai, quando e com qual modelo) está em
[Mensagens automáticas](docs/mensagens-automaticas.md). Rode `npm run test:whatsapp`.

A ação de confirmar atendimento nos modelos de mensagem está documentada em
[Modelos de WhatsApp](docs/modelos-whatsapp.md).

Consulte [api-clinic/docs/WHATSZU_LOCAL.md](../api-clinic/docs/WHATSZU_LOCAL.md) para configuração local, TLS, autenticação e webhook.

## Cadastro de clínicas

Consulte [api-clinic/docs/CADASTRO_CLINICAS.md](../api-clinic/docs/CADASTRO_CLINICAS.md) para validação, criação do endereço padrão, consistência e testes.

## Cadastro de pacientes

Consulte [api-clinic/docs/CADASTRO_PACIENTES.md](../api-clinic/docs/CADASTRO_PACIENTES.md) para a relação de erros de validação e exibição por campo.

## Refinar prontuário com IA

Antes de alterar o botão Refinar com IA, a revisão da sugestão ou a API de refinamento, leia
[Refinar prontuário](docs/refinar-prontuario.md) e [Refinamento de prontuário (API, travas e LGPD)](../api-clinic/docs/REFINAMENTO_PRONTUARIO.md).
A IA só pode melhorar a redação: nunca remova as travas que preservam números, doses, datas e negações,
nunca grave a sugestão antes do aceite e nunca coloque texto clínico em logs ou auditoria.

## Orçamentos

Consulte [docs/orcamentos.md](docs/orcamentos.md) (formas de pagamento com valor, aprovação, vencimento, importação) e a
[API](../api-clinic/docs/ORCAMENTOS_V2.md). Rode `npm run test:attendance` e, na API, `npm run test:budgets-v2`.

## Detalhes do paciente

Cabeçalho das abas (ícone, título e subtítulo), Galeria e demais regras da tela em
[docs/detalhes-paciente.md](docs/detalhes-paciente.md) e [docs/galeria-pacientes.md](docs/galeria-pacientes.md).
Toda aba usa `PatientTabHeader`. Anamneses e Termos são tabelas (`PatientRecordsTable`, sem
seleção em lote enquanto não houver ação em massa), em
[Tabelas de Anamneses e Termos](docs/detalhes-paciente.md#tabelas-de-anamneses-e-termos). Rode `npm run test:patients` e `npm run test:uploads`.

## Painel do médico

Consulte [API](../api-clinic/docs/SUMMARY_MEDICO.md) e [Interface](docs/resumo-medico.md) para a Visão Geral do médico logado.

## Assinatura do usuario

Consulte [API e trial](../api-clinic/docs/ASSINATURA_E_TRIAL.md) e [Interface da assinatura](docs/assinatura-perfil.md) para plano, avisos de acesso, pagamentos e checkout.

## Atendimento em andamento

Consulte [docs/atendimento.md](docs/atendimento.md) (layout, visão geral, minimizar, salvamento, contrato de erros, checkout e fotos) e o contrato da API em `api-clinic/docs/ATENDIMENTO_CONTRATO.md`. Rode `npm run test:attendance` e `npm run test:uploads`.

## Onboarding (criação da clínica e planos)

Consulte [Onboarding: visual](docs/onboarding-visual.md), [Onboarding: contrato de erros](docs/onboarding-contrato.md) e [Onboarding, teste gratuito e assinatura](docs/onboarding-assinatura-e-trial.md). Rode `npm run test:signup`.

## Membros da Equipe

Consulte [docs/equipe.md](docs/equipe.md) para a tabela da equipe ativa, convites pendentes, cancelamento, permissões, segurança do token do convite e testes. Rode `npm run test:team` no CRM e `npm run test:employees` na API.

## Novidades a cada commit (obrigatório)

Todo commit do CRM também passa pela avaliação de novidade, sem perguntar. Siga [Novidades do produto](../api-clinic/docs/NOVIDADES.md):
o texto é gravado na `api-clinic` e a mensagem do commit termina com `Novidade: sim` ou `Novidade: nao`.

## Avisos de novas funcionalidades

O balão azul de novidade e a tag "Novo" são componentes prontos. Leia
[docs/avisos-funcionalidades.md](docs/avisos-funcionalidades.md) (como criar, público, prazo e dispensa) e
[Avisos (API)](../api-clinic/docs/AVISOS_NOVIDADES.md).

- **Ao entregar uma função nova que muda o que a pessoa vê ou faz, pergunte se o produto quer o balão de aviso**
  (se o pedido já disser, siga o pedido). Ajuste pequeno ou correção não ganha balão.
- Quando for ter aviso, adicione um item em `src/features/feature-notices/catalog.ts`. **Nunca** crie outro balão,
  outra tag "Novo" nem guarde "já vi" em `localStorage`.
- O ícone representa a função (ex.: escudo com check para permissões), o público é uma permissão do catálogo
  (nunca `user.role`) e todo aviso acaba em **no máximo um mês** depois da publicação.
- Rode `npm run test:feature-notices` no CRM e na API.

## Notificações (caixa de entrada do sino)

Consulte [docs/notificacoes.md](docs/notificacoes.md) (dropdown da TopBar, agrupamento de repetições, marcar como lida, permissão de push) e o contrato da API em [api-clinic/docs/NOTIFICATIONS.md](../api-clinic/docs/NOTIFICATIONS.md) (coalescência de 24h, `POST /read` por ids). Rode `npm run test:notifications` no CRM e na API.

## Monitoramento de workflows

Consulte [Execuções v2](../api-clinic/docs/WORKFLOW_RUNS.md) e [Interface de execuções](docs/execucoes-workflows.md).

## Tempo real (WebSocket)

Consulte [API e eventos](../api-clinic/docs/REALTIME.md) e [Interface](docs/tempo-real.md) para atualizar telas quando o paciente assina termos ou responde anamneses.

## Armazenamento administrativo

Consulte [Armazenamento administrativo](../api-clinic/docs/ADMIN_STORAGE.md)
e [Interface administrativa](../crm-clinica-admin/docs/ARMAZENAMENTO.md)
para totais, inventário, permissões, índices, cache e testes.

## Sidebar do admin

A sidebar do `crm-clinica-admin` usa grupos expansíveis e só cria categoria nova para algo muito importante e diferente. Consulte [Sidebar do admin](../crm-clinica-admin/docs/SIDEBAR.md).

## Cabeçalho de página do admin

Toda página do `crm-clinica-admin` usa `AppPageHeader` (ícone, título e subtítulo, como a Auditoria do sistema). Consulte [Cabeçalho padrão](../crm-clinica-admin/docs/PADRAO_CABECALHO_PAGINA.md).

## Disparos de WhatsApp do admin

Consulte [API, sorteio da espera, worker e erros](../api-clinic/docs/ADMIN_DISPAROS.md),
[Interface de disparos](../crm-clinica-admin/docs/DISPAROS.md) e o
[prompt de design](../crm-clinica-admin/docs/DISPAROS_PROMPT_DESIGN.md). Rode
`npm run test:admin-broadcasts` na API.

## Gestão de equipe do admin

Consulte [Gestão de Equipe](../crm-clinica-admin/docs/GESTAO_EQUIPE.md) para a tela `/team`, rotas e regras de remoção.

## Operação no admin (leads, atendimentos e protocolos)

Consulte [Operação no admin](../crm-clinica-admin/docs/OPERACAO.md) e [API e etapas](../api-clinic/docs/OPERACAO_AGENTES.md). Rode `npm run test:operation` na API.

## Lia no admin (uso, tokens e erros)

Consulte [Lia no admin](../crm-clinica-admin/docs/LIA_ADMIN.md) e [Observabilidade administrativa da Lia](../api-clinic/docs/LIA.md#observabilidade-administrativa-uso-tokens-e-erros).

## Tabela padrão do admin

Toda listagem em linhas no `crm-clinica-admin` deve usar `AppDataTable`. Consulte [Tabela padrão do admin](../crm-clinica-admin/docs/TABELA_PADRAO.md).

## Dashboard do admin

Consulte [API e fórmulas](../api-clinic/docs/DASHBOARD_ADMIN.md) e [Interface do admin](../crm-clinica-admin/docs/DASHBOARD.md) para receita estimada, funil, saúde da base, Lia, permissões e verificação.

## Landing page institucional (home)

Consulte [Home da landing page](../landing-page/docs/home.md) para seções, movimento com scroll, conteúdo do FAQ (fonte única em `landing-page/src/seo/product.js`), CTAs e verificação.

## Campanhas de cadastro (feira Posicionamento no Digital)

Consulte [Landing page /evento](../landing-page/docs/evento.md),
[API, checkout e consulta de origem](../api-clinic/docs/ASSINATURA_E_TRIAL.md#campanha-de-autocadastro-com-teste-na-stripe),
[Cadastro e onboarding no app](docs/onboarding-assinatura-e-trial.md#campanha-da-feira-teste-com-cartão),
[Painel de campanhas no admin](../crm-clinica-admin/docs/CAMPANHAS.md),
[Testes do fluxo de cadastro e checkout](../api-clinic/docs/TESTES_FLUXO_CADASTRO_CHECKOUT.md)
e [Filtros do admin](../crm-clinica-admin/docs/LISTAS_ADMINISTRATIVAS.md#origem-do-cadastro-campanha-da-feira).

## WhatsApp das clínicas no admin

Consulte [API e regras](../api-clinic/docs/ADMIN_WHATSAPP_CLINICAS.md) e [Interface](../crm-clinica-admin/docs/WHATSAPP_CLINICAS.md) para status de conexão, última queda, erros e dados de depuração por clínica. Rode `npm run test:whatsapp-admin` na API e `npm run test:whatsapp` no admin.

## Carregamento das telas

Antes de criar rota, modal pesado ou importar biblioteca grande, leia [docs/carregamento-telas.md](docs/carregamento-telas.md).
Tela em rota é sempre `() => import(...)`. Rode `npm run test:auth`.

## Deploy na VPS

Consulte [docs/deploy-vps.md](docs/deploy-vps.md) antes de alterar o `Dockerfile`, o `nginx.conf` ou as variáveis `VITE_*` do build.

## Equipe que já passou pela clínica (obrigatório)

Quem já fez parte da equipe continua aparecendo no que é histórico. Guia: [EQUIPE_V2.md](../api-clinic/docs/EQUIPE_V2.md#quem-já-saiu) e [equipe.md](docs/equipe.md#quem-já-saiu).

- Auditoria, registros e **filtros de consulta** mostram a equipe atual **e quem já saiu**, pelo nome.
  Nunca monte filtro de consulta só com
  `clinic.staff` ou `activeEmployees`, nem mostre "Sem profissional" ou "Usuário" para quem ainda tem conta.
- **Foto em todo lugar:** onde aparece alguém da equipe, use `TeamAvatar` (CRM). Mostra a foto, ou a inicial.
  Quem saiu aparece com o ícone de usuário que saiu em fundo cinza, sem etiqueta.
- **LGPD:** a API nunca assina a URL da foto de quem saiu. Para foto de equipe em registros, use `peopleByIds`
  (`former-members.service.ts`), nunca `getSignedProfilePhotoUrl` direto.
- Tela que **cria ou atribui** algo (agendamento, bloqueio, cargo) usa só a equipe atual.
- Toda entrada e saída da equipe gera auditoria **com a clínica**: `EMPLOYEE_LEAVE` quando a pessoa sai,
  `EMPLOYEE_REMOVE` quando outra pessoa a remove.
- Quem saiu não tem acesso nem conta vaga no plano, e as listas de pessoas não devolvem e-mail nem telefone.
