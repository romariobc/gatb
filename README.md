# GATB · Gestão de Antimicrobianos

Piloto de estudos em farmácia hospitalar e desenvolvimento web. O projeto explora uma pergunta da passagem de plantão: ao abrir um caso, o que o próximo profissional consegue entender sobre o tratamento e as pendências da equipe?

[Abrir demonstração na Vercel](https://gatb-piloto.vercel.app) · [Abrir na Cloudflare](https://gatb-piloto.romariobc.workers.dev)

![Cartões recolhidos com dias efetivos restantes e previsão de término](docs/painel.jpg)

Os cartões começam recolhidos, com altura uniforme, identificação, medicamentos e quantidade de pendências. Abra **Ver acompanhamento** para consultar um paciente por vez e expanda o antibiótico desejado para acessar seus registros e ações.

Na aba **Em curso**, os filtros permitem ver pacientes com pendências abertas, com pelo menos um antibiótico atualmente suspenso ou com tratamentos próximos do término. O último filtro considera antibióticos em curso com até dois dias efetivos restantes, incluindo aqueles que já alcançaram o prazo previsto. Medicamentos programados para começar no futuro ficam fora desse critério. A busca por nome, leito ou antimicrobiano é aplicada junto ao filtro. Trocar o filtro, pesquisar ou mudar de aba recolhe os cartões. A aba **Histórico** reinicia a seleção em **Todos**. **Exportar pacientes exibidos em PDF** respeita a aba, o filtro, a busca e a ordem dos cartões. O relatório inclui todos os antibióticos de cada paciente selecionado, mesmo quando apenas um medicamento corresponde à busca ou ao filtro, com saldo de dias efetivos e previsão de término por medicamento. Com zero pacientes encontrados, o botão fica desabilitado.

Cada medicamento mostra os dias efetivos restantes e a data de término prevista. A previsão soma os dias de suspensão já registrados ao calendário inicial e supõe continuidade após a retomada. Durante uma suspensão aberta, a previsão aguarda a retomada. Medicamentos encerrados mostram a data de encerramento, e pacientes com alta mostram essa situação. Chegar a zero dias restantes mantém o registro aberto até o encerramento ser registrado pela equipe.

## Experimente uma passagem de plantão

1. Localize o **Caso Aurora**, no leito 104, e abra **Ver acompanhamento**. Expanda o antibiótico para consultar a indicação e os registros. Na primeira visita ele aparece no terceiro dia de um ciclo fictício de sete dias.
2. Leia a **Indicação** e as **Pendências do plantão** no cartão. Identifique quem acompanha a próxima ação. Conclua uma pendência e confira o registro em **Concluídas**.
3. Clique em **Dar alta** e abra **Histórico**. Confira a data de encerramento, a indicação e as pendências vinculadas ao caso. Use **Restaurar** para voltar ao painel ativo.

Um paciente pode ter vários antibióticos, cada um com indicação, início, duração e contador próprios. No cadastro, use **Adicionar outro antibiótico**. No cartão de um paciente existente, use **Adicionar antibiótico**. A prorrogação altera apenas o medicamento escolhido. Cada antibiótico pode ser encerrado ou suspenso com data e motivo obrigatórios. O medicamento continua visível, inclusive após recarregar, dar alta ou restaurar o paciente. O PDF também inclui a situação, a data e o motivo. Um antibiótico suspenso pode ser retomado com data e motivo obrigatórios. O histórico mantém todas as suspensões, retomadas e encerramentos em ordem de registro, inclusive no PDF. A retomada pode ocorrer a partir da data da suspensão, até hoje. Novos registros respeitam a data do evento anterior. O painel e o PDF mostram dias efetivos, dias corridos e dias de suspensão. A barra e os alertas de duração usam os dias efetivos. A contagem é por data, com início e encerramento inclusivos. O dia da suspensão é descontado e o dia da retomada volta a contar. Suspender e retomar no mesmo dia desconta zero dias. Durante uma suspensão aberta, os dias corridos continuam aumentando e os efetivos ficam parados. O encerramento do antibiótico ou a alta do paciente limita a contagem na respectiva data. Exemplo fictício, início em 10/12, suspensão em 12/12 e retomada em 15/12, consultado em 16/12, resulta em 7 dias corridos, 3 suspensos e 4 efetivos. Registros antigos de suspensão também são preservados ao retomar. A alta move o paciente com todos os seus medicamentos para o histórico. O PDF apresenta uma linha por antibiótico. Cadastros anteriores com um medicamento são convertidos ao abrir o painel, preservando as pendências e mensagens.

A demonstração inicia com dois casos ativos e um encerrado. Use apenas dados fictícios. As alterações sobrevivem ao recarregamento e ficam na sessão da aba. Cada endereço tem seu próprio armazenamento. A colaboração entre profissionais em dispositivos diferentes está fora do escopo desta edição.

## O que aprendemos construindo o piloto

| Dificuldade observada | Decisão de projeto | O que ainda exige estudo |
| --- | --- | --- |
| A contagem D3/D7 ajuda a situar um tratamento, mas o cartão não explica sua indicação. | O cartão apresenta a indicação registrada e as pendências abertas com ação e responsável. As mensagens preservam a conversa. | Avaliar se o profissional identifica a próxima ação e quem a acompanha sem abrir a conversa. |
| O modo de teste anterior devolvia registros fixos. A atualização simulava sucesso, mas uma nova leitura recuperava os exemplos originais. | A edição pública usa a mesma coleção da sessão para cadastrar, atualizar, encerrar e restaurar um caso. | Avaliar concorrência e autoria antes de retomar a escrita compartilhada. |
| Datas fixas faziam todos os exemplos envelhecer. A contagem também usava a diferença absoluta para um início futuro. | Os exemplos são criados em relação à data da primeira visita. Um início futuro aparece como programado. | Confirmar com a equipe a convenção de contagem em transferências e interrupções. |
| A primeira publicação na Vercel terminou com status pronto, mas a página retornou 404. | Corrigimos a lista de arquivos enviados e verificamos o endereço público, o painel e a passagem para o histórico. | Repetir a verificação a cada publicação nos dois provedores. |

O rótulo **Reavaliar** expressa a proximidade do fim previsto no exemplo. O piloto não foi validado para orientar decisões clínicas. A hipótese de reduzir tempo ou perdas na passagem de plantão ainda requer observação de uso.

## Como funciona

O navegador recebe HTML, CSS e JavaScript da Vercel ou do Cloudflare Workers Static Assets. A camada em `public/demo.js` cria os casos e mantém as alterações em `sessionStorage`. A interface em `public/script.js` calcula os dias, renderiza os cartões e conduz as transições. A exportação usa jsPDF e AutoTable carregados de uma CDN externa.

A versão anterior usava Azure Functions e Cosmos DB. O código e os workflows históricos estão em `legacy/azure/`. O piloto público funciona independentemente desses serviços. Em 14/12/2026, o portal de cobrança da Microsoft confirmou que a **Assinatura do Azure 1 foi excluída**. Os encargos da assinatura foram de R$ 0,00 em novembro e de R$ 0,00 em dezembro até a data da consulta. As faturas consultadas não identificaram cobranças do GATB.

## Executar e publicar

Para reproduzir o piloto com Python instalado, execute na raiz:

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory public
```

Abra [o painel local](http://127.0.0.1:8000). O projeto dispensa compilação e credenciais locais para esta experiência.

| Destino | Publicação |
| --- | --- |
| Vercel | Projeto `gatb-piloto`, conectado ao GitHub, com saída em `public/`. Configuração em `vercel.json`. |
| Cloudflare | Worker `gatb-piloto`. Execute `npx wrangler@4 deploy` na raiz com uma conta autorizada. O diretório publicado está em `wrangler.jsonc`. |

## Pergunta para o próximo ciclo

Durante uma passagem de plantão simulada, o profissional que recebe o caso consegue localizar **a indicação, a dúvida pendente e quem deve respondê-la**? O próximo estudo pode registrar quais dessas informações ele encontra, onde procura e em que ponto precisa pedir ajuda.
