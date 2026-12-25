# Correções pendentes

Resultado do teste completo de 22/12/2026, feito no navegador e na API com o banco DEV.
O roteiro para repetir está em [Plano de testes](plano-de-testes.md). O marketing ficou de fora, a pedido.
As situações sem tela ou sem tratamento estão em [Lacunas de contrato](lacunas-de-contrato.md).

Em 23/12/2026 tudo foi corrigido, menos o que está marcado como aberto: **A12** (precisa de decisão) e a segunda parte de
**S3, S4 e S6**. Do C5 falta a tela de desbloqueio no admin; do C1, conferir em produção (Linux, Node 24).
O plano foi refeito no mesmo dia; os achados novos estão na [seção 6](#6-achados-ao-refazer-o-plano).
**Provado** = reproduzido no teste. **Código** = visto na leitura, sem reproduzir.

## 1. Críticos

- [x] **C1. Nenhuma imagem válida é enviada** (logo, foto de perfil, foto de paciente). Provado.
  - Causa: o `sharp` 0.35.5 devolve um buffer com `SharedArrayBuffer`, que o SDK da AWS recusa. A API responde 500 (502 no logo).
  - Onde: `api-clinic/src/services/s3.service.js` (linhas 232, 279 e 286). Conferir também `src/blog/blog.media.js:80`.
  - Como corrigir: enviar uma cópia, `Body: Buffer.from(buffer)`. Testado isoladamente: sem a cópia falha, com a cópia funciona.
  - Atenção: a `main` usa a mesma versão do `sharp`. Testei em Windows com Node 22; falta conferir em produção (Linux, Node 24).
  - Os testes atuais não pegam porque simulam o S3. Criar um que use o SDK real contra um servidor local falso.

- [x] **C2. Uma clínica consegue ver dados de paciente de outra.** Provado.
  - `POST /v2/financeiro/contas` aceita `party.patientId` de outra clínica. Depois, `GET /contas` devolve nome, telefone e CPF. É preciso saber o ID do paciente.
  - `categoryId` de outra clínica também é aceito.
  - Onde: `api-clinic/src/v2/financas/financeiro/controllers/financeiro.controller.ts` (134, 179-184, 216-233).
  - Como corrigir: ao criar e editar, conferir se paciente e categoria são da clínica logada; limitar o `populate` por `clinicId`.

- [x] **C3. Código malicioso em anotação ou termo roda no navegador de outra pessoa.** Provado nas Anotações do paciente e na tela pública do termo.
  - Como o login fica no `localStorage`, esse código poderia roubar a sessão.
  - Onde: `PatientNoteCard.vue:77`, `SignConsentTermView.vue:456`, `ViewConsentTermModal.vue:159`.
  - Como corrigir: passar o HTML por `sanitizeRecordHtml` (`src/utils/recordHtml.js`, já existe) e limpar também na API ao gravar.

- [x] **C4. "Sair de todos os dispositivos" não derruba todos os acessos.** Provado.
  - `PUT /v2/auth/me` e o cadastro devolvem um token antigo de 7 dias, que continua valendo depois do logout geral e não aparece em Dispositivos Conectados.
  - Onde: `api-clinic/src/api/auth/auth.controller.js:758,767` e `src/middlewares/auth.middleware.js`.
  - Como corrigir: parar de emitir esse token e recusar token sem sessão registrada.

- [x] **C5. Dois logins rápidos bloqueiam a clínica para sempre.** Provado duas vezes, com a senha certa.
  - Dois logins do mesmo IP em menos de 100 ms geram um bloqueio sem prazo. Todos naquela rede passam a ver "E-mail ou senha incorretos".
  - Não há tela nem rota para desbloquear. Além disso, 5 erros de senha em 15 minutos bloqueiam a rede inteira por 30 minutos.
  - Onde: `api-clinic/src/v2/acesso/auth/services/fraud-detection.service.ts` e `models/ip-blocklist.model.ts`.
  - Como corrigir: dar prazo ao bloqueio silencioso, contar por IP + conta e permitir desbloquear pelo admin.

- [x] **C6. Totais de Contas a receber e a pagar estão errados.** Provado em Contas a receber; a pagar usa a mesma tela.
  - Os cartões somam só as 20 contas da página. No teste a tela mostrou **R$ 22.450,00** e o total real era **R$ 147.730,00**. "Em aberto" mostrou R$ 2.040,00; o real era R$ 45.005,00.
  - Onde: `crm-clinica/src/views/pages/financeiro/FinanceiroContasView.vue:109-120`.
  - Como corrigir: a API devolver os totais do filtro inteiro e a tela usar esses valores.

- [x] **C7. O plano Enterprise Plus perde o Financeiro.** Provado.
  - A API responde que o módulo "faz parte do plano Premium". Os workflows antigos também são bloqueados.
  - Onde: `api-clinic/src/middlewares/plan-auth.js:22` e `crm-clinica/src/composables/usePlanAccess.js`.
  - Como corrigir: incluir `enterprise_plus` e usar uma lista única de planos.

## 2. Altos

- [x] **A1. Conta que vence hoje aparece como "Atrasada" a partir do meio-dia.** Provado. O vencimento é salvo às 12h e comparado com a hora atual. Comparar por dia, no fuso da clínica (`financial-account.model.ts:271`, `financeiro.controller.ts:554-557`).
- [x] **A2. Conta vencida com pagamento parcial não entra em "vencidos".** Provado: 12 das 21 vencidas ficaram fora. Separar "parcial" de "atrasada".
- [x] **A3. A edição de conta aceita valores impossíveis.** Provado em `PATCH /financeiro/contas/:id`: valor menor que o já pago, marcar como paga sem baixa e gravar o valor pago direto. Tirar `status` e `paidAmountCents` do que o cliente envia.
- [x] **A4. Campo "Nome do fornecedor" aparece em conta a receber.** Provado. O `v-else` está preso ao aviso de erro, não ao seletor (`FinanceiroContaDrawer.vue:436-447`).
- [x] **A5. A API aceita senha `123456`.** Provado. A tela exige caractere especial, a API só 6 caracteres. Definir uma regra única (`auth.schema.ts:16`).
  - Corrigido: Regra única na API e no CRM: 8 a 128 caracteres, sem senha comum e diferente do e-mail. Vale só para senha nova.
- [x] **A6. Orçamento confia no preço enviado pelo navegador.** Provado: item de R$ 500 aceito por R$ 1 sem desconto registrado. Recalcular na API.
  - Corrigido: A API decide o preço cheio; valor combinado menor fica registrado como desconto, maior é recusado.
- [x] **A7. Excluir produto com saldo e kit ativo não avisa nada.** Provado na API. Bloquear ou pedir confirmação com o impacto.
  - Corrigido: Responde 409 com o impacto; a tela pede uma segunda confirmação.
- [x] **A8. Lote repetido e quantidade quebrada são aceitos.** Provado: mesmo número de lote duas vezes no mesmo produto, e 1,5 em produto que não aceita fração.
  - Corrigido: Os dois são recusados, com o erro no campo.
- [x] **A9. Dá para iniciar e finalizar hoje um atendimento marcado para daqui a 8 dias.** Provado na tela, sem aviso. Pedir confirmação.
  - Corrigido: Pede confirmação com o dia marcado, no quadro, no detalhe e pelo endereço direto.
- [x] **A10. Atualizar a página fecha Configurações e Perfil.** Provado com `/?settings=1&tab=cargos` e `/?profile=1`. A rota pública vazia casa primeiro com `/`, passa pelo login e perde os parâmetros (`src/router/index.js:19-23`).
  - Corrigido: As telas de entrada saíram do endereço `/`; F5 e login preservam a aba.
- [x] **A11. Imagem corrompida responde "erro interno" (500).** Provado na foto de perfil e em `/v2/uploads`. O logo já responde certo; reutilizar a mesma validação.
  - Corrigido: Responde 400 "Não conseguimos ler essa imagem", em todos os envios.
- [ ] **A12. Cargos padrão muito abertos.** Provado: recepcionista e médico veem prontuário e financeiro, excluem pacientes e editam procedimentos; a recepcionista também cria workflows. **Precisa da sua decisão** se é intencional.
  - **Aguarda decisão.** Clínicas novas já nascem com o modelo enxuto. As que existiam mantêm os cargos abertos, para ninguém perder acesso sem aviso ([Permissões](../../../api-clinic/docs/PERMISSOES.md#cargos)).

## 3. Médios

### Chamadas repetidas e lentidão

- [x] **M1. Criar um agendamento recarrega a agenda 4 vezes** (cada uma com 33 KB) e os bloqueios 3 vezes. Recarregar uma vez só: hoje o `stores/appointments.js` e o `calendario.vue` fazem isso, e provavelmente o aviso em tempo real também.
  - Corrigido: Uma recarga só (medido na tela).
- [x] **M2. `/v2/auth/me` (6 a 9 KB) roda a cada troca de tela e de aba do paciente.** Guardar por alguns minutos e atualizar quando o acesso mudar.
  - Corrigido: Vale por 3 minutos e é invalidado na hora quando o acesso muda.
- [x] **M3. Atendimentos busca a mesma lista 2 vezes ao abrir** (`AppointmentsView.vue:578` e `601`).
  - Corrigido: Uma busca só.
- [x] **M4. Contas a pagar busca a lista 2 vezes** ao vir de Contas a receber.
  - Corrigido: Uma busca só.
- [x] **M5. Contas a receber baixa 100 pacientes (162 KB) ao abrir.** A busca do seletor já é feita na API, então essa carga é desnecessária.
  - Corrigido: Carga removida.
- [x] **M6. Kits baixa todos os produtos e procedimentos ao abrir.** Buscar só ao criar ou editar.
  - Corrigido: Kits não baixa mais os produtos ao abrir. A lista de procedimentos continua, porque a tabela mostra os nomes.
- [x] **M7. O resumo financeiro faz 6 chamadas**, com dados que se repetem entre resumo, análise e caixa.
  - Corrigido: São 5 chamadas, sem repetir dados: resumo, análise, caixa, lucratividade e a lista de profissionais.

### Mensagens e formulários

- [x] **M8. Mensagens técnicas ou em inglês na resposta da API:** "Invalid input: expected string, received undefined", "Use ISO 8601", "produtoId é obrigatório", "nenhum token fornecido", "Rota não encontrada: /v2/…".
  - Corrigido: Texto padrão em português na API inteira.
- [x] **M9. Erro de código ao sair de qualquer campo de senha**, e o aviso de Caps Lock não some. Passar o evento em `PasswordInput.vue:88`.
- [x] **M10. Cadastro vazio só reclama dos termos.** Mostrar todos os campos obrigatórios de uma vez.
  - Corrigido: Todos os campos aparecem de uma vez.
- [x] **M11. Onboarding: campos preenchidos pelo CEP continuam vermelhos** com "Campo obrigatório.".
  - Corrigido: O erro some quando o CEP preenche o campo.
- [x] **M12. Três mensagens genéricas proibidas** em `SubscribeButton.vue:18`, `CreatePatientView.vue:203` e `ComponentesView.vue:17`. A busca nos dois projetos achou 16 no total.
  - Corrigido: Textos trocados pelo motivo.
- [x] **M13. Anamnese: a tela exige as 19 respostas, mas a API aceita só uma.** Usar a mesma regra nos dois lados.
  - Corrigido: A API usa a mesma regra da tela.
- [x] **M14. `?page=abc` devolve página nula** no estoque em vez de avisar.
  - Corrigido: Responde 400 no campo.
- [x] **M15. Envio repetido de conta financeira cria duas contas** se as duas requisições chegarem juntas. O clique duplo normal na tela está protegido; falta proteger na API.
  - Corrigido: Protegido por chave de envio; o segundo pedido recebe a mesma conta.

### Segurança complementar

- [x] **M16. Faltam cabeçalhos de segurança** (`nosniff`, HSTS) e a API revela `x-powered-by: Express`.
  - Corrigido: Cabeçalhos em todas as respostas e `x-powered-by` removido.
- [x] **M17. Páginas públicas que não deveriam estar no ar:** `/componentes` (laboratório interno) e `/proposta-comercial.html` (proposta de janeiro com preços antigos).
  - Corrigido: `/componentes` só em desenvolvimento; a proposta não entra no build.
- [x] **M18. Links de termo e anamnese apontam sempre para produção**, mesmo no DEV (`anamnesis.service.js:22`, `anamnesis-notification.service.js:95`, `consent-term.service.js`).
  - Corrigido: Usa `FRONTEND_URL` de cada ambiente.

## 4. Aparência e textos

- [x] **V1. Minigráficos falsos no Financeiro.** A curva é uma lista fixa de números multiplicada pelo total, e sobe mesmo com R$ 0,00. Usar histórico real ou remover (`buildSparkline`).
  - Corrigido: Curva falsa removida.
- [x] **V2. IDs internos na tela:** "ID: #1E7133" no paciente e "ID #07FF2D" no agendamento.
  - Corrigido: Trocados por dia e horário, ou retirados.
- [x] **V3. O aviso de sucesso cobre os botões** de ação no canto inferior direito.
  - Corrigido: O aviso foi para o topo, ao centro.
- [x] **V4. Finalizar atendimento sem cobrança exige 3 etapas** com tudo zerado. Permitir finalizar na primeira.
  - Corrigido: Uma etapa só quando não há valor a cobrar.
- [x] **V5. Ícone de pessoa não aparece em Atendimentos:** falta importar `User` (`AppointmentsView.vue:10` e `873`).
  - Corrigido: Importado.
- [x] **V6. Planos fora da ordem de preço** (Equipe, Essencial, Clínica) e botão "Fazer downgrade" em inglês.
  - Corrigido: Em ordem de preço, com "Plano menor que o atual".
- [x] **V7. Textos cortados:** "Anamneses Pende…", "Todos os profissi…", nomes na agenda quando há dois no mesmo horário, exemplo do apelido do paciente.
  - Corrigido: Quebram em duas linhas; a agenda se adapta à largura do bloco.
- [x] **V8. Acentos e padrão:** "convenios", "PACIENTE/CONVENIO", "Ver detalhes" e "Ver Detalhes", "Aniversariantes Mês".
  - Corrigido: Padronizados.
- [x] **V9. "Atividades Recentes" lista consultas futuras** ("em 2 dias"). Trocar o título ou o conteúdo.
  - Corrigido: O título virou "Consultas e atividades".
- [x] **V10. Botão "Voltar" verde no cadastro de paciente**, com mais destaque que o normal para uma ação secundária.
  - Corrigido: Agora é secundário.
- [x] **V11. Logo: a tela diz PNG ou JPG até 2 MB, a API aceita também WebP e até 5 MB.**
  - Corrigido: A tela diz JPG, PNG ou WebP até 5 MB.
- [x] **V12. No celular, botões menores que 32 px** em Pacientes (22), Procedimentos (19), Lotes (9) e Movimentações (9).
  - Corrigido: Conferido em 375 px em 15 telas: nenhum botão abaixo de 32 px.

## 5. Simplificações

- [x] **S1. Um nome para cada coisa.** Hoje há vários:

  | Assunto | Nomes usados hoje | Sugestão |
  | --- | --- | --- |
  | Tela inicial | Resumo, Painel de Controle, Visão Geral | Resumo |
  | Marcação | Agendamento, Consulta, Atendimento | Agendamento antes, Atendimento durante e depois |
  | Pessoas | Funcionário, Membro, Equipe | Membro da equipe |
  | Quem atende | Médico, Profissional | Profissional |
  | Planos | basic/Básico/Essencial, premium/Equipe, enterprise/Clínica | Essencial, Equipe, Clínica |

  - Corrigido: Nomes em [Componentes compartilhados](../componentes-compartilhados.md#um-nome-para-cada-coisa), aplicados no CRM, na API e no admin.

- [x] **S2. Logo da clínica em dois campos** (`logoUrl`, marcado como legado, e `logo`) em `clinics.model.js:34-35`. Migrar para um.
  - Corrigido: Só `logo` é gravado; `logoUrl` ainda é lido nas clínicas antigas.
- [ ] **S3. O arquivo `logo_brand.svg` existe 6 vezes** entre CRM, admin e landing; no CRM são 3 cópias iguais. As bandeiras também estão duplicadas entre CRM e admin (1,1 MB cada).
  - **Parte feita.** No CRM há uma cópia só. As de CRM, admin e landing e as bandeiras ficam: são repositórios separados, sem pacote comum.
- [ ] **S4. A API publica as rotas em três endereços** (raiz, `/v1` e `/v2`; 226, 224 e 500 rotas). Achei só `/subscriptions` ainda chamando fora da v2 no CRM. Migrar, medir o uso e desligar o resto.
  - **Parte feita.** O CRM só chama `/v2`, e a API registra no log `[LEGADO]` quem ainda usa os endereços antigos. Falta desligá-los, depois de 30 dias sem uso em produção.
- [x] **S5. `/subscriptions` e `/billing` fazem a mesma coisa.** Manter um.
  - Corrigido: `/v2/billing` foi removido.
- [ ] **S6. Erros em formatos diferentes** entre v1, v2 e admin, e três textos para a mesma validação.
  - **Parte feita.** v2 e o tratamento central usam um formato só. Os corpos próprios da v1 mudam junto com o desligamento do S4.
- [x] **S7. Funções repetidas no CRM:** `formatDate` definida 28 vezes, `formatCurrency` 9, `formatTime` 4, `formatDateTime` 4.
  - Corrigido: Reunidas em `src/utils/format.js`; só formatos especiais ficaram locais.
- [x] **S8. `vue-toastification` virou só um apelido do `vue-sonner`** (`vite.config.ts:87`), mas segue importado em 69 arquivos e no `package.json`. Trocar os imports e remover o pacote.
  - Corrigido: Imports trocados e pacote removido.
- [x] **S9. Rota `/termo/:token` declarada duas vezes** e mapa de planos por rota que não tem efeito (`usePlanAccess.js`).
  - Corrigido: Rota repetida e mapa sem efeito removidos.
- [x] **S10. Arquivos muito grandes:** `FacialPlanningHofTab.vue` (3.253 linhas), `PatientDetailView.vue` (2.413), `calendario.vue` (1.980).
  - Corrigido: Estilos em arquivo próprio e regras do planejamento facial em módulo testado: 1.280, 1.176 e 1.311 linhas.
- [x] **S11. 25 testes da API não estão em nenhum script.** Todos passam, mas ninguém os roda. Criar `test:whatsapp`, `test:workflows` e um `test:all`.
  - Corrigido: `test:all` roda todos os arquivos; `test:whatsapp` e `test:workflows` criados.
- [x] **S12. O seed de demonstração falha com `MONGO_TLS=false`** (`api-clinic/scripts/seed/helpers.ts`).
  - Corrigido: Corrigido.

## 6. Achados ao refazer o plano

- [x] **R1. "Entrar com este e-mail" aparecia em qualquer erro de e-mail no cadastro.** Agora, só quando o e-mail já tem conta.
- [x] **R2. O relatório de armazenamento guardava a chave dos arquivos no cadastro da clínica**, contra a própria
  documentação. Agora guarda só motivo e contagem. Achado porque o `test:all` passou a rodar um teste esquecido.
- [x] **R3. Os aceites do termo público não funcionavam pelo teclado nem com leitor de tela.**
- [x] **R4. "Dados inválidos" ainda aparecia** em Financeiro, Estoque e acesso. Trocado pela mensagem padrão.
- [x] **R5. Testes locais podiam gravar no bucket de produção.** Sem chaves `AWS_*`, o SDK usa as de `~/.aws`. O
  `test:all` e o teste de carga agora bloqueiam isso ([Testes](../../../api-clinic/docs/TESTES.md)).
- [x] **R6. Uma assinatura fictícia (3,9 KB) foi gravada no bucket de produção** durante este teste, antes do R5.
  Apagada em 23/12/2026, com autorização; a pasta da clínica fictícia ficou vazia.
- [ ] **R7. Dois procedimentos com o mesmo nome são aceitos**, sem aviso. Decidir se deve avisar.
- [ ] **R8. O cadastro de paciente anuncia "Step 1 of 2" em inglês** no leitor de tela. O texto é fixo na biblioteca `reka-ui`.
- [ ] **R9. Confirmações nativas do navegador** (`window.confirm`) em cerca de 20 pontos, como excluir paciente. Trocar por `AppConfirmDialog`.
- [ ] **R10. `npm run lint` do CRM não roda:** o ESLint instalado exige um arquivo de configuração novo.
