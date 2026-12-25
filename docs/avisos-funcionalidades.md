# Avisos de novas funcionalidades

Balão azul que apresenta uma novidade e tag "Novo" que marca onde ela fica. Os dois são reutilizáveis:
**um aviso novo é um item no catálogo**, sem componente, rota de API ou `localStorage` próprios.

O balão avisa dentro do sistema, por tempo limitado. O histórico público, escrito a cada commit, fica em
[Novidades do produto](../../api-clinic/docs/NOVIDADES.md).

## Quando usar

Em função nova que muda o que a pessoa vê ou faz e que ela pode não encontrar sozinha. Ajuste pequeno,
correção e mudança só de visual não ganham balão. Se o pedido não disser, pergunte se o dono do produto quer o aviso.

## Comportamento

| Ação da pessoa | Balão | Tag "Novo" |
| --- | --- | --- |
| Ainda não viu | Aparece ao abrir o sistema | Aparece |
| "Entendi" ou X | Some | Continua |
| Botão principal, ou abrir a novidade por qualquer caminho | Some | Some |

- Vale por pessoa e em qualquer aparelho: o que já foi visto fica guardado na [API](../../api-clinic/docs/AVISOS_NOVIDADES.md).
- Um balão por vez, na ordem do catálogo.
- Até 768px o balão é compacto (textos, ícone e espaços menores); os botões continuam com 44px de toque.
- Fica escondido com o menu do celular, Configurações, perfil ou novo agendamento aberto, e volta depois.
- Não trava a tela nem rouba o foco. Fica abaixo de menus, drawers e modais.
- Sem o elemento apontado na tela (atendimento em tela cheia), não aparece.
- Se a consulta falhar, nada aparece. Se só a gravação falhar, o aviso some e volta na próxima abertura do sistema.

## Criar um aviso

1. Adicione o item em `src/features/feature-notices/catalog.ts`:

   ```ts
   {
     key: 'nome-da-novidade',            // definitiva; nunca reutilize
     icon: ShieldCheck,                  // ícone lucide que represente a função
     title: 'Agora existe ...',          // até umas 40 letras
     text: 'O que muda para a pessoa.',  // uma ou duas frases, sem termo técnico
     actionLabel: 'Ver ...',
     to: { query: { settings: '1', tab: 'cargos' } }, // ou { path: '/estoque' }
     permission: 'equipe.change_role',   // quem deve ver
     anchor: { desktop: 'clinic-menu', mobile: 'mobile-menu' },
     until: '2027-01-22',                // último dia: no máximo um mês após publicar
   }
   ```

2. **Alvo**: o balão aponta para `data-notice-anchor="<nome>"`. Já existem `clinic-menu` (menu da clínica) e
   `mobile-menu` (Menu da [barra do celular](barra-celular.md); o balão abre acima dele). Para outro lugar, coloque o atributo no elemento.
3. **Tag "Novo"**: numa aba de Configurações, basta `notice: '<chave>'` em `allTabs` de `SettingsView.vue`; ela
   já some ao abrir. Em outro lugar, use `<NewTag v-if="featureNotices.isNew('<chave>')" />`.
4. **Tela da novidade fora de Configurações**: ao abrir, chame `featureNotices.open('<chave>')` se `isNew` for verdadeiro.
5. **Público** é sempre uma permissão do catálogo, nunca `user.role`.
6. Rode `npm run test:feature-notices` e atualize a tabela abaixo.

**Prazo:** no máximo um mês depois da publicação. Se a publicação atrasar, ajuste a data.
Depois do prazo o aviso para de aparecer sozinho; remova o item e as marcações na próxima mudança do módulo.

## Avisos ativos

| Chave | Quem vê | Até | Onde fica a tag |
| --- | --- | --- | --- |
| `cargos-permissoes` | Quem tem `equipe.change_role` (dono e gerente, nos cargos modelo) | 22/01/2027 | Configurações → Cargos e Permissões |

## Peças

| Peça | Arquivo |
| --- | --- |
| Catálogo | `src/features/feature-notices/catalog.ts` |
| Quem mostra o balão (montado no `DefaultLayout`) | `src/features/feature-notices/FeatureNoticeHost.vue` |
| Balão (visual e posição) | `src/components/global/FeatureBalloon.vue` |
| Tag "Novo" | `src/components/global/NewTag.vue` |
| Store (`balloon`, `isNew`, `dismiss`, `open`) | `src/stores/featureNotices.ts` |
| Cliente da API | `src/api/featureNotices.ts` |

`FeatureBalloon` recebe `anchor`, `title`, `text`, `icon`, `actionLabel`, `dismissLabel` e `placement`
(`right` ou `bottom`; sem espaço à direita vai para baixo) e emite `action` e `dismiss`. O visual está em
[Componentes → Balão de novidade](<Design System/componentes.md#balão-de-novidade-e-tag-novo>).

**Publicação:** publique a API antes ou junto do CRM. Sem a rota, nenhum aviso aparece.

## Versão no menu e bolinha de novidade

O símbolo com a versão, no fim da sidebar (no celular, em **Meu Perfil**), abre a
[página de novidades](../../landing-page/docs/novidades.md) do site em outra aba. Quando sai uma versão que a pessoa ainda
não abriu, aparece uma bolinha azul. Ela some ao clicar, em todos os aparelhos da pessoa.

- É automático: a versão vem da API e muda quando há [novidade publicada](../../api-clinic/docs/NOVIDADES.md#versão-vista-no-sistema).
  Não há nada para cadastrar aqui, nem público ou prazo.
- Não há consulta própria: a versão vem no perfil (`/v2/auth/me`), que o app já busca ao abrir e ao mudar de tela, no máximo
  a cada 3 minutos. Só o clique em uma versão nova envia algo.
- Sem essa informação, aparece a versão do `package.json`, sem bolinha, e o link continua funcionando.
- O endereço do site vem de `VITE_LANDING_URL` (padrão `https://www.agendadoutor.com`).
- Peças: `src/components/global/BrandVersionLink.vue`, `src/stores/novidades.ts` e `src/api/novidades.ts`.
- Teste: `npm run test:feature-notices`. Prévia: `npm run dev:sidebar-preview` com `?nova=1`.

**Publicação:** API primeiro, depois o site e o CRM. Assim a página já mostra a novidade quando a bolinha aparecer.
