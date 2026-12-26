# Configurações

Janela aberta por `?settings=1&tab=<parte>` em cima de qualquer tela. O endereço manda: a parte aberta vem
de `tab`; sem ela (ou sem permissão), abre a primeira no computador e a lista de assuntos no celular.

| Assunto | Parte (`tab`) | Permissão |
| --- | --- | --- |
| Clínica | Identidade (`identidade`) | Todos veem; alterar exige `configuracoes.geral` |
| | [Endereços](unidades-atendimento.md) (`unidades`) | `configuracoes.unidades` |
| | Horário de funcionamento (`horario`) | `configuracoes.horarios` |
| | Regras da agenda (`configuracoes`) | `configuracoes.geral` |
| Modelos | [Anamnese e termos](termos-e-anamneses.md) (`anamnese`, `termos`) | `configuracoes.modelos` |
| Equipe | [Membros](equipe.md) (`funcionarios`), [Cargos](permissoes.md#tela-de-gestão) (`cargos`) | `equipe.view` |
| | Histórico de atividades (`auditoria`) | `auditoria.view` |

## Como é montada

- `SettingsView.vue`: lista das partes, permissões, novidade ("Novo") e o aviso de sair sem salvar.
- `SettingsShell.vue`: a janela. No computador, menu ao lado e conteúdo à direita. Até 768px, a lista toma a
  tela e cada parte abre por cima dela, com um voltar; o voltar do aparelho faz o mesmo.
- O botão principal da parte entra em `#tab-actions` com `<Teleport defer to="#tab-actions">`.
- Blocos: `PatientPanel` com `SettingsRow` (nome e explicação de um lado, valor ou controle do outro).
  `SettingsWaiting` é o carregamento; `SettingsNote`, o vazio e o erro.

## Salvar

- `SettingsSaveBar` fica sempre presa embaixo, à direita, e só liga quando algo mudou.
- Partes que mexem nos dados da clínica usam `useClinicForm`: se a conta for atualizada durante a edição, o que
  foi escrito não se perde.
- Parte com formulário próprio avisa a janela por `useUnsavedSettings`. Trocar de parte, fechar ou voltar com
  mudança pergunta "Sair sem salvar?". Recarregar a página não pergunta.
- O editor de cargo, os acessos do membro e o convite também usam `useUnsavedSettings`: sair de Configurações com
  eles mudados pergunta antes.
- CNPJ e CEP chegam da API só com números: formate ao montar o formulário, senão abrir já conta como mudança.
- Parte com algo aberto por cima da própria lista (um endereço, um cargo) usa `useSettingsLevel`: no celular o
  voltar fecha isso primeiro.
- Logo: aparece na hora e só sobe ao salvar. Se o envio falhar, nada é salvo.

## Histórico de atividades

Blocos por dia, com foto de quem fez, o que fez e a hora. Bolinha verde é criado, azul é atualizado e vermelha é
excluído. Tocar no registro mostra o valor antigo e o novo. "Filtrar" separa por pessoa (inclusive quem saiu) e por
assunto.

## Conferir

`npx vitest run --config vitest.team.config.js tests/team-settings-window.spec.js`. Na prévia do sistema inteiro,
`sessionStorage.configuracoes = 'vazio'` ou `'erro'` mostra os outros estados (`tests/system-preview/settings.js`).
