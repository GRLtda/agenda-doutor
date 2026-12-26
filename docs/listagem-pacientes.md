# Lista e cadastro de pacientes

## Lista (`/pacientes`)

[PatientsListView.vue](../src/views/pages/pacientes/PatientsListView.vue), com as peças em `src/components/pages/pacientes/`:

| Peça | Função |
| --- | --- |
| `PatientsOverview` | Total, barra colorida e os quatro grupos (desenho em `global/SituationOverview`) |
| `PatientContacts` | Lista separada por letra, como a agenda de contatos |
| `PatientPeek` | Cartão do paciente escolhido |
| `PatientSearch` / `PatientFilter` | Lupa que abre a busca no lugar / filtro por profissional |

### Situação

Cada paciente está em um grupo só. As regras ficam em [patientSituation.js](../src/utils/patientSituation.js) e usam os filtros da API:

| Grupo (no celular) | Filtro | Cor |
| --- | --- | --- |
| Com horário (Marcados) | `scheduling=with` | azul |
| Vieram há pouco (Recentes) | `scheduling=without`, `attendance=last90` | verde |
| Sumidos há 90 dias (Sumidos) | `scheduling=without`, `attendance=overdue` | âmbar |
| Ainda não vieram (Novos) | `scheduling=without`, `attendance=never` | violeta |

Tocar num grupo filtra a lista; tocar de novo, ou em **Limpar**, tira o filtro. Os números são da clínica toda (uma consulta de um item por grupo) e não mudam com a busca nem com o profissional. A mesma cor aparece nas iniciais e no ponto de cada linha.

### Busca e filtro

- **Busca:** por nome, CPF, telefone ou e-mail, com ou sem máscara e acento. Espera 300 ms. A tecla `/` abre, Esc limpa, e vazia ela recolhe. No celular, a busca aberta ocupa a linha.
- **Profissional:** só aparece com mais de um na clínica. Traz quem atendeu ou vai atender o paciente; não é um responsável fixo.
- Tudo é filtrado na API, antes da paginação. Uma resposta atrasada não troca uma consulta mais nova.

### Lista e cartão

- Vêm 30 por vez; a próxima parte carrega ao chegar perto do fim. Não há paginação, seleção em lote nem tabela.
- Um clique mostra o cartão; dois abrem a ficha. No computador, o primeiro paciente já vem aberto ao lado. Até 768px, o cartão é uma gaveta que abre no toque.
- O cartão mostra última visita, próximo horário, contato e profissional. **Agendar** ou **Ver horário** é o próximo passo e **Ficha** abre os detalhes. Os três pontos têm ver, agendar, editar e excluir.
- Telefone e e-mail copiam ao clicar (`CopyContact`, só acima de 768px).
- **Ver horário** abre o detalhe do agendamento na própria tela, com carregamento e nova tentativa. **Agendar** abre o formulário com o paciente preenchido. Ao salvar ou fechar o detalhe, a lista e os números se atualizam no lugar.
- Excluir pergunta antes, cancela os atendimentos futuros e diz quantos foram.
- Carregando usa `AppSkeleton`; vazio usa `patients-empty.svg`; falha mostra o motivo e **Tentar de novo**.

## Cadastro (`/pacientes/novo`)

[CreatePatientView.vue](../src/views/pages/pacientes/CreatePatientView.vue): uma página só, sem etapas. Nome, telefone e gênero bastam.

- **Blocos:** `PatientMainFields` (obrigatórios), `PatientExtraFields` (nascimento, CPF, e-mail, apelido, como conheceu) e `PatientAddressFields`. A [edição da ficha](detalhes-paciente.md#detalhes-e-edição) usa os mesmos.
- **Ao lado** (acima de 1024px), `PatientDraft` monta o cartão enquanto a pessoa digita.
- **Nascimento** é digitado, `dd/mm/aaaa`. Data que não existe, futura ou de mais de 130 anos é recusada.
- **Endereço:** o CEP preenche rua, bairro, cidade e UF. **Não sei o CEP** abre os campos vazios. CEP não encontrado deixa escrever à mão ou tentar de novo.
- **Cadastro repetido:** telefone ou CPF já usado mostra um aviso com link para a ficha. Não impede de salvar.
- **Erros** aparecem no campo depois de tentar salvar e somem ao corrigir; a tela vai até o primeiro. O que a API recusa também volta para o campo.
- **Botões** presos embaixo: **Cadastrar** abre a ficha; **Cadastrar e agendar** abre o agendamento e depois a ficha.
- Vindo do chat do WhatsApp, nome e telefone chegam preenchidos por `history.state.patientPrefill`, nunca pela URL.

Regras em [patientForm.js](../src/utils/patientForm.js) e envio em [usePatientForm.js](../src/composables/usePatientForm.js).

## Permissões

| Ação | Permissão |
| --- | --- |
| Ver a lista | `pacientes.view` |
| Adicionar, editar, excluir | `pacientes.create`, `pacientes.edit`, `pacientes.delete` |
| Agendar | `atendimentos.create` |

## API

`src/api/patients.js` usa `/v2/patients` (`docs/PACIENTES_V2.md`, na API) e devolve `{ total, page, pages, limit, data }`, mais `professionalCount` e `professionalOptions`. Filtro vazio não é enviado.

- `search`, `professional`, `scheduling=with|without` e `attendance=never|recent|last90|overdue` (nunca veio, últimos 30 dias, últimos 90, mais de 90).
- Cada paciente traz `lastAppointment` (último **Realizado**), `nextAppointment` (próximo **Agendado** ou **Confirmado**) e `professional`. Falta e cancelamento não contam.

Critérios completos: [Listagem de pacientes na API](../../api-clinic/docs/LISTAGEM_PACIENTES.md).

## Testes

`npm run test:patients` e `npm run test:design-system`. Para ver sem login: `npm run dev:system-preview` (`http://127.0.0.1:5191/#/pacientes`).
