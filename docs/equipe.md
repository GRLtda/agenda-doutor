# Membros da Equipe

Aba de Configurações → **Membros da Equipe**. Abre pelo menu da clínica ou direto por
`/configuracoes?tab=funcionarios`, que redireciona para a Visão Geral com o modal de
Configurações (`?settings=1&tab=funcionarios`).
Componente: `src/views/pages/configuracoes/tabs/EmployeesSettings.vue`. Dados:
`src/stores/employees.js` e `src/api/employees.js`. API:
`api-clinic/src/api/employees/` (rotas em `employees.routes.js`).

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
  7 dias após o envio). Um convite expirado continua pendente no banco e **bloqueia um
  novo convite para o mesmo e-mail** até ser cancelado; por isso ele continua listado
  e pode ser cancelado.
- **Menu do convite:** "Copiar link" (só em convites válidos e só para quem gerencia) e
  "Cancelar convite" (confirmação; botão "Manter convite" desiste). Cancelar libera o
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
- **Permissões:** só `owner` e `gerente` veem "Convidar Funcionário" e os menus de ação.
  Os demais cargos veem as tabelas somente para leitura.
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

| Rota | Quem | Observação |
| --- | --- | --- |
| `GET /api/employees` | qualquer usuário da clínica | `activeEmployees` (`_id`, `name`, `email`, `phone`, `role`, `profilePhotoUrl`) e `pendingInvitations` (`_id`, `email`, `role`, `status`, `createdAt`, `tokenExpires`, `token`), do mais novo ao mais antigo |
| `POST /api/employees/invite` | `owner`, `gerente` | valida e-mail, cargo, conta existente, convite duplicado e limite de médicos |
| `DELETE /api/employees/invite/:id/cancel` | `owner`, `gerente` | muda o convite para `cancelled` e registra auditoria |
| `PUT /api/employees/:id/role` | `owner`, `gerente` | valida cargo e limite de médicos do plano |
| `DELETE /api/employees/:id/remove` | `owner`, `gerente` | remove do `staff` e desvincula a clínica |

**Segurança:** o `token` do convite é a chave do link de cadastro. `GET /api/employees`
**só devolve o `token` para `owner` e `gerente`**; os demais cargos recebem os convites
sem ele (e a tela não oferece "Copiar link").

## Como testar

```powershell
npm run test:team            # CRM: tela (tabelas, alternância, cancelar, demitir, cargos, permissões) e store
npm run dev:equipe-preview   # prévia isolada em http://127.0.0.1:5186/ (API simulada, sem login)
                             # ?convite=ok faz "Convidar Funcionário" dar certo e mostra o "Convite criado"
```

Na prévia: `?erro=1` faz as ações falharem com o motivo da API; `?papel=recepcionista`
mostra a visão somente leitura; `?tela=cargos` abre Cargos e Permissões; `?vagas=0` simula o plano
cheio e `?plano=basic` o plano de um médico. Na API (`api-clinic`): `npm run test:employees`.

Conferir manualmente em desktop e celular: foto e inicial, alternar Equipe ativa e
Convites pendentes, copiar link, cancelar convite (e reenviar para o mesmo e-mail),
alterar cargo, demitir e a visão de um usuário sem permissão de gerenciar.

## Convite para quem já tem conta

O link de convite (`/e/:token`) leva quem já tem conta para `/convite/:token`. A tela pede o
login com o e-mail convidado, mostra a clínica e o cargo e oferece "Sair da clínica atual e
aceitar" ou "Recusar convite". Contrato em `api-agendadoutor/docs/EQUIPE_V2.md`.
