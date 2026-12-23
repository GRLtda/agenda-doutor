# Membros da Equipe

Aba de Configurações → **Membros da Equipe**. Abre pelo menu da clínica ou direto por
`/configuracoes?tab=funcionarios`, que redireciona para a Visão Geral com o modal de
Configurações (`?settings=1&tab=funcionarios`).
Componente: `src/views/pages/configuracoes/tabs/EmployeesSettings.vue`. Dados:
`src/stores/employees.js` e `src/api/employees.js`. API:
`api-clinic/src/v2/clinica/employees/`.

## O que a tela faz

Uma única área em tabela (`AppTableList`, mesmo padrão de Pacientes e Modelos) com
dois modos, alternados pelo botão à direita do título:

| Modo | Botão para chegar | Colunas |
| --- | --- | --- |
| **Equipe ativa** (padrão) | "Equipe ativa" (com a contagem), visível nos convites | Membro (foto, nome e e-mail), Cargo, Telefone, Ações |
| **Convites pendentes** | "Convites pendentes" (com a contagem), visível na equipe | Convidado (e-mail), Cargo, Enviado em, Válido até, Situação, Ações |

- **Foto:** quem tem foto de perfil aparece com ela (`profilePhotoUrl`, URL assinada
  devolvida pela API). Sem foto, ou se a imagem não carregar, mostra a inicial do nome
  sobre fundo azul claro, como na lista de pacientes.
- **Quem aparece:** o proprietário e os funcionários da clínica, **exceto o usuário
  logado**. O proprietário não tem menu de ações.
- **Cargo:** selo colorido. "Alterar cargo" (menu da linha) troca o selo por um seletor
  na própria célula; escolher o cargo salva na hora. Escape ou clique fora cancela.
  No plano básico a opção Médico(a) não existe.
- <a id="vagas-de-médico"></a>**Vagas de médico:** no cabeçalho, ao lado de "Equipe ativa", `DoctorSeats` mostra em barra de progresso quantos médicos do plano estão em uso
  (proprietário, membros com cargo de médico e convites pendentes) e quantas vagas restam. Sem vaga,
  oferece "Falar com o suporte" (WhatsApp). Na tabela, quem ocupa vaga tem o selo cinza "Conta como médico" ao lado do cargo. Telefones usam `formatPhone`. Se a
  contagem não carregar, só o contador some; a API confere a vaga em cada mudança.
- **Demitir:** pede confirmação (`AppConfirmDialog`) antes de remover. A pessoa perde o
  acesso à clínica e só volta com um novo convite.
- **Situação do convite:** "Aguardando aceite" ou "Expirado" (passou de `tokenExpires`,
  7 dias após o envio) ou "Recusado" (últimos 30 dias). O expirado não impede um novo convite.
- **Menu do convite:** "Copiar link" (só em convites válidos), "Reenviar convite" (gera outro link, envia o
  e-mail e invalida o anterior; serve para expirado e recusado) e "Cancelar convite" (confirmação; botão "Manter convite" desiste). Cancelar libera o
  e-mail para um novo convite.
- **Convidar Funcionário** continua como ação principal do cabeçalho (`#tab-actions`),
  abrindo `InviteEmployeeModal`.
- **Convite criado (celebração):** ao gerar o convite, o drawer troca de etapa com
  `<Transition name="ds-step" mode="out-in">` (480ms), anima o degradê do cabeçalho
  (`StepDrawer success`) e mostra, pelo `StepSuccess`, o mesmo desenho de
  "Anamnese anexada" ([Animações → Celebração de conclusão](Design%20System/animacoes.md#celebração-de-conclusão)):
  Lottie `check.json` (154px; 136px no celular), "Tudo pronto" em verde, "Convite criado
  com sucesso", o cartão com e-mail, cargo e validade (7 dias) e o cartão do link
  (`FormInput` somente leitura + botão "Copiar"). O título do drawer vira "Convite
  criado". Copiar (no cartão ou no rodapé) troca os dois botões e o texto de apoio para
  "Copiado" por 1,8s, além do toast. Se o navegador bloquear a cópia, o toast explica
  que é preciso selecionar o link no campo e copiar manualmente. Com `navigator.share`,
  "Compartilhar" aparece no meio do rodapé. Erro da API (e-mail já convidado, limite de
  médicos) fica no campo de e-mail e nunca celebra.
- **Permissões:** convidar e reenviar exigem `equipe.invite`; cancelar convite e demitir, `equipe.remove`; trocar cargo,
  `equipe.change_role` ou `equipe.manage_permissions`. Sem elas, a ação não aparece.
- **Avisos:** a pessoa convidada recebe o link por e-mail. Quem convidou e o dono são avisados do aceite e da recusa.
  Quem já está em outra clínica vê, antes de aceitar, quantos atendimentos futuros tem nela, e o dono de lá é avisado.
- **Estados:** esqueleto no primeiro carregamento (as ações seguintes recarregam a lista
  sem piscar), vazio da equipe, vazio de convites (com atalho "Ver equipe ativa") e
  falha de carregamento com mensagem e "Tentar novamente".
- **Celular:** a tabela rola na horizontal e a coluna **Ações fica fixa** na direita.

## Erros e mensagens

Falhas de ação aparecem em toast (não há campo de formulário associado) com o motivo
devolvido pela API, por exemplo "Não há mais vagas de médico para este cargo…" ou
"Convite pendente não encontrado.". Sem resposta da API, o store usa um texto de apoio
("Não foi possível cancelar o convite. Verifique sua conexão e tente novamente."),
sem termos técnicos. O erro de e-mail no convite continua no campo, em
`InviteEmployeeModal`.

## API

As telas usam `/v2/employees`. Rotas, permissões, erros e avisos: [Equipe e convites na v2](../../api-clinic/docs/EQUIPE_V2.md).

**Segurança:** o `token` do convite é a chave do link. Só quem tem `equipe.invite` o recebe; recusados vêm sem ele.

## Como testar

```powershell
npm run test:team            # CRM: tela (tabelas, alternância, cancelar, demitir, cargos, permissões) e store
npm run dev:equipe-preview   # prévia isolada em http://127.0.0.1:5186/ (API simulada, sem login)
                             # ?convite=ok faz "Convidar Funcionário" dar certo e mostra o "Convite criado"
```

Na prévia: `?erro=1` faz as ações falharem com o motivo da API; `?papel=recepcionista`
mostra a visão somente leitura; `?tela=cargos` abre Cargos e Permissões; `?vagas=0` simula o plano
cheio e `?plano=basic` o plano de um médico. Na API (`api-clinic`): `npm run test:employees` e `npm run test:employees-v2`.

Conferir manualmente em desktop e celular: foto e inicial, alternar Equipe ativa e
Convites pendentes, copiar link, cancelar convite (e reenviar para o mesmo e-mail),
alterar cargo, demitir e a visão de um usuário sem permissão de gerenciar.

## Convite para quem já tem conta

O link de convite (`/e/:token`) leva quem já tem conta para `/convite/:token` (`InvitationView.vue`),
que usa o visual do onboarding (`OnboardingShell`, sem etapas e sem logo acima do título).
Contrato em [Equipe e convites na v2](../../api-clinic/docs/EQUIPE_V2.md#convite-para-quem-já-tem-conta).

1. **Convite:** foto da clínica atual e da que convidou, cargo, prazo para responder, **Aceitar convite** e **Recusar convite**.
   Sem login, pede para entrar; com outra conta, oferece trocar de conta.
2. **Confirmação (só para quem já está em uma clínica):** mostra os atendimentos que ficam, a perda de acesso e o
   aviso à clínica. O botão conta **10 segundos** ("Confirmar em 10s") antes de liberar **Confirmar troca**.
   Voltar ao convite reinicia a contagem. A espera é só da tela, para dar tempo de ler. Quem não tem clínica aceita direto.
3. **Resultado:** "Tudo pronto!" (**Ir para o painel** recarrega o app, porque clínica, cargo e permissões mudaram) ou "Convite recusado".

A foto é o logo cadastrado pela clínica (`ClinicAvatar.vue`); sem logo, ou se ele não abrir, aparece o ícone de prédio.
Quando não dá para aceitar (dono de clínica, sem vaga), a tela mostra o motivo da API e só permite recusar.
Falhas aparecem em `OnboardingNotice`, sem sair da etapa.

Prévia: `npm run dev:onboarding-preview` e `http://127.0.0.1:5190/?v=invite`, com `&foto=0` (sem logo), `&clinica=0`
(sem clínica atual), `&bloqueado=1`, `&erro=1` (aceitar falha) e `&login=0`.

## Quem já saiu

Quem saiu some da tela da equipe, mas continua no histórico pelo nome atual da conta. A foto não: a clínica
não recebe mais a imagem (LGPD), e a API nem gera o link.

### Avatar da equipe

Toda tela que mostra alguém da equipe usa [TeamAvatar](../src/components/global/TeamAvatar.vue) (`person`, `size`):

- **Da equipe:** foto; sem foto, ou se ela falhar, a inicial.
- **Quem saiu:** `UserMinus` em fundo cinza (`--ds-border`) no lugar da foto. "Não faz mais parte da equipe" aparece ao passar o mouse e para leitor de tela.
- Basta `{ _id, name }`: a foto e a situação vêm de `currentClinic.staff`. Se a API mandar `isFormer`, ele prevalece. Sem `_id` ou sem a equipe carregada, mostra a inicial, sem afirmar que a pessoa saiu.
- **Onde está:** seletores de profissional e usuário, auditoria, Pacientes, detalhes e histórico do agendamento, conflitos de bloqueio, atendimentos excluídos, procedimentos do atendimento, notas, planejamento facial, orçamento, galeria, movimentações do estoque, acessos do membro e barra lateral.

### Filtros

- **Seletores:** opção de pessoa leva `person`; o `StyledSelect` desenha o avatar.
- **Auditoria:** o filtro usa `GET /v2/audit/members`. Cada linha traz `user.photoUrl` e `user.isFormer`.
- **Financeiro e Calendário:** `useFormerProfessionals()` e `withFormer()` (`src/composables/useFormerProfessionals.js`) juntam a equipe atual com quem já atendeu. **Pacientes** recebe tudo pronto da lista.
- **Criar agendamento e bloqueio:** só a equipe atual. No Calendário, filtrar por quem saiu não preenche o bloqueio novo.
- Se a consulta falhar, a tela avisa e o filtro segue com a equipe atual.

Testes: `npm run test:team` (avatar), `npm run test:audit`, `npm run test:financeiro` e, na API, `npm run test:employees-v2`.
