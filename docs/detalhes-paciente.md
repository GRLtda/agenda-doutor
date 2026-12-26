# Detalhes do paciente

Ficha em `/pacientes/:id/:tab?` ([PatientDetailView.vue](../src/views/pages/pacientes/PatientDetailView.vue)). Peças em `src/components/pages/pacientes/`.

## Estrutura

| Peça | Função |
| --- | --- |
| `PatientHeader` | Quem é, última visita, próximo horário e um botão: **Agendar** ou **Ver horário**. Nos três pontos, Editar cadastro e Aplicar anamnese |
| `PatientTabs` | Menu das partes da ficha, em três grupos: Paciente, Tratamento e Documentos |
| `PatientPanel` | Bloco com título e cartão branco. `flush` encosta a lista nas bordas; botões no slot `actions` |
| `PatientSplit` + `PatientSplitRow` | Lista de um lado e item aberto do outro |

- **Computador:** topo e menu ficam ao lado e acompanham a rolagem.
- **Celular:** o menu vira uma barra de nomes presa no topo, com a aba aberta no centro e um botão que mostra todas. Fora de Detalhes, o topo encolhe para uma linha.
- **Item aberto em espaço estreito** (até 620px de bloco): toma o lugar da lista. O voltar do aparelho fecha o item em vez de sair da aba, e a lista volta onde estava.
- **Carregando:** a ficha já aparece na forma final e só os dados piscam (`AppSkeleton`). Cada aba tem o próprio carregamento, vazio e, onde busca os dados, erro com **Tentar de novo**.
- **Permissões:** aba sem permissão não aparece (`allowedPatientTabs`), e a URL também é conferida. Sem `agenda.view` nem `atendimentos.view`, as visitas somem do topo.
- Perguntas antes de agir (enviar de novo, excluir, reabrir) usam um só `AppConfirmDialog`, pelo evento `ask`.

Aba nova: use `PatientPanel` e, se tiver lista, `PatientSplit`. O `PatientTabHeader` é o cabeçalho antigo: só resta em `PatientNotesTab`, as anotações do atendimento, que o escondem no modo compacto. Não use em tela nova.

## Abas

| Aba | Componente | O que mostra |
| --- | --- | --- |
| Detalhes | `PatientDetailsTab` | Cadastro, últimas 5 visitas e anamneses |
| Histórico | `PatientHistoryTab` | Visitas; na aberta, situação, duração, fotos, procedimentos e prontuário |
| Anotações | `PatientNotes` | Anotações para ler, escrever, fixar e excluir |
| Anamneses | `PatientAnamnesesTab` | Anamneses e as respostas |
| Procedimentos | `PatientProceduresTab` | Cada procedimento e todas as vezes que foi feito |
| Planejamento | `PatientPlanningTab` | [Planejamento](#planejamento) |
| Galeria | `PatientMediaGallery` | [Galeria dos pacientes](galeria-pacientes.md) |
| Orçamentos | `PatientBudgetsTab` | [Orçamentos](orcamentos.md) |
| Termos | `PatientConsentTermsTab` | Termos, texto e assinatura |

### Detalhes e edição

- Campo vazio mostra **Adicionar**, que abre a edição direto nele. Telefone, e-mail e CPF copiam ao clicar, no computador.
- `PatientEditForm` usa os mesmos campos do [cadastro](listagem-pacientes.md#cadastro-pacientesnovo). Só confere o que a pessoa mudou: dado antigo incompleto não impede de salvar. O erro da API volta para o campo.
- **Editar cadastro**, de qualquer aba, ou `?edit=true` na URL leva a Detalhes já editando.

### Anotações

O texto ainda não salvo vira **Rascunho** e fica guardado enquanto a ficha estiver aberta, mesmo trocando de aba. Cancelar com texto escrito pergunta antes. O texto é limpo ao mostrar e também na API.

### Anamneses e Termos

| | Pendente | Concluído | Expirado |
| --- | --- | --- | --- |
| Anamnese | Copiar link, Enviar de novo | Respostas e PDF | Enviar de novo |
| Termo | Copiar link, Enviar de novo | Assinatura, PDF, Enviar ao paciente | Enviar de novo |

- Expirados ficam recolhidos no fim da lista (**Ver n expirados**). Anamnese expirada que já foi enviada de novo sai da lista.
- **Enviar de novo** pergunta antes. A anamnese vale mais 7 dias; o termo ganha um link novo de 30 dias. Sem WhatsApp conectado ou sem `marketing.enviar`, o link é renovado e a pessoa copia.
- As setas ao lado do título buscam respostas e assinaturas novas.
- Situação com `PatientStatusBadge`: verde, âmbar ou cinza. Mais em [Termos e anamneses](termos-e-anamneses.md).

## Planejamento

`PatientPlanningTab.vue` (lista, produtos e salvamento) e `FacialMap.vue` (rosto). Regras puras em `facialPlanning.js`: produtos, unidades, cores, soma por produto e posição. API: `docs/PLANEJAMENTO_FACIAL_V2.md`.

- **Computador:** na esquerda, os planejamentos e os produtos com o total de cada um; na direita, o rosto. **Celular:** a lista abre o planejamento no lugar dela, com os cinco produtos numa linha em cima do rosto. Rosto e quantidade cabem na tela, sem rolar.
- **Marcar:** um toque no rosto marca o produto escolhido. O ponto mostra a quantidade, e o próximo do mesmo produto já vem com a última usada. Arrastar o ponto muda o lugar e a região. Toque fora do rosto ou Esc fecha o ponto.
- **Quantidade:** fica na faixa de baixo, no lugar das observações enquanto há um ponto aberto, para não tampar o rosto. Tem menos, campo, mais, cinco atalhos (`QUANTITIES`) e tirar ponto. Vazio ou zero não vale: volta a última quantidade.
- **Aproximar:** botões, pinça com dois dedos ou Ctrl + roda do mouse, de 1 a 3 vezes. Com o rosto perto, arrastar move a imagem. A tela cheia aparece só onde o navegador permite e nunca no celular.
- **Salvar:** sozinho, 0,9 s depois da última mudança. Vai na hora ao trocar de planejamento, sair da aba, guardar o celular, finalizar ou baixar o PDF. Um pedido por vez. Se falhar, a faixa vermelha oferece **Tentar de novo** e os pontos ficam guardados enquanto a aba estiver aberta.
- **Finalizar** aparece com pelo menos um ponto, trava a edição e mostra **PDF**. **Reabrir para editar** fica nos três pontos. Planejamento de atendimento não finaliza nem reabre aqui: mostra **Ver atendimento**.
- **Permissões:** ver exige `planejamento_facial.view`; criar, marcar, finalizar e reabrir, `planejamento_facial.edit`.

Testes: `npm run test:patients` (`patient-tabs-planning.spec.js` e `facial-planning-rules.spec.js`).

### Planejador do atendimento

O atendimento ainda usa `FacialPlanningHofTab.vue`, com o visual e os controles anteriores: botão Salvar, pontos sem número e, com zoom acima de 100%, **Ctrl + arrastar** ou o botão do meio do mouse para mover. O sidebar **Novo planejamento facial** abre dentro do planejador durante a tela cheia e no `body` fora dela. Quando a tela de atendimento for refeita, deve passar a usar `FacialMap.vue`.

## Atendimentos excluídos

Excluir um atendimento leva junto o prontuário e os pagamentos, mas nada é apagado de vez.
No fim da lista do Histórico, quem tem `atendimentos.delete` vê **Ver n excluídos**, com o
botão Restaurar (`GET /v2/appointments/deleted` e `POST /v2/appointments/:id/restore`).
O motivo de uma restauração recusada aparece no aviso.

## Testes

`npm run test:patients` e `npm run test:uploads` (galeria). Para ver sem login: `npm run dev:system-preview` (`http://127.0.0.1:5191/#/pacientes`).
