# Radar PNAE: corrigir fontes com "HTTP 404" (ex.: Araguaína)

## Por que dá 404
- "HTTP 404" quer dizer que a página não existe. Os endereços cadastrados para Araguaína foram sugeridos pela IA na Busca inteligente e estão errados:
  - `araguaina.to.gov.br/licitacoes/` → não existe
  - `araguaina.to.gov.br/transparencia/licitacoes/` → não existe
- O portal de verdade é `transparencia.araguaina.to.gov.br/transparencia`. Ele só monta a lista de licitações dentro do navegador e não deixou ler a lista de fora (testei com um navegador automático: a lista não carregou). Portanto ler o site direto não vai funcionar para Araguaína.
- **Araguaína já está coberta pelo PNCP**: as 2 chamadas de Araguaína no Radar vieram de lá (Escola Manoel Gomes e Escola Estadual Prof. João Alves Batista, ambas abertas). Ou seja, nenhuma oportunidade de Araguaína está sendo perdida por causa desse 404.

## O que muda
1. **Correção automática de endereço quebrado.** Quando uma fonte der 404, o Radar:
   - abre a página inicial do mesmo site;
   - procura links de "Licitações", "Transparência", "Compras" ou "Chamada pública", inclusive em subdomínios oficiais (ex.: `transparencia.araguaina...`);
   - passa a monitorar o primeiro link que abrir. A situação mostra "endereço corrigido automaticamente".
   - Se nenhum link funcionar, a situação fica "endereço não existe — já coberto pelo PNCP" (quando o município tem chamadas do PNCP) ou "endereço não existe — revise ou desative".
2. **Situações mais claras em Fontes**: "endereço não existe (404)" em vez de "bloqueado/erro: HTTP 404"; "site carrega só no navegador" para portais como o de Araguaína.
3. **Busca inteligente**: endereços com 404 deixam de vir marcados para adicionar (já são "Não confirmada"). A IA também passa a preferir a página inicial da prefeitura em vez de inventar caminhos.
4. **Limpeza agora**: rodar a correção nas 2 fontes de Araguaína e nas demais fontes que estão com 404.

## Detalhes técnicos
- `radar-pnae/processarFonte`: no erro `HTTP 404/410`, chamar `descobrirPaginaLicitacao(url)`: baixa a origem (e a raiz do domínio sem `www`/com `www`), extrai links com `LINK_LICITACAO` em hosts que terminam no mesmo domínio-base `.gov.br`, testa até 4. Atualiza `radar_fontes.url` e `url_efetiva` com o primeiro que der 200 e tiver texto útil; senão, define o status descritivo (consultando `radar_chamadas` com `origem='pncp'` do município).
- Página com menos de 1.500 caracteres de texto e um bundle JS → status "site carrega só no navegador".
- Função pura `mesmoDominioOficial(a, b)` em `match.ts`, com testes (`transparencia.araguaina.to.gov.br` ~ `araguaina.to.gov.br` = sim; `prodataweb.inf.br` = não).
- Ação `reparar_fontes` (para as fontes com 404) e chamada única após o deploy.
