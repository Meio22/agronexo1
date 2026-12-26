# Radar PNAE: fontes com endereço errado ou certificado inválido (ex.: Sítio Novo do Tocantins)

## Por que dá esse erro
- O endereço cadastrado (`sitionovo.to.gov.br`) **não é o site da prefeitura**. Ele aponta para um servidor de hospedagem genérico: o certificado de segurança pertence a "prodns.com.br", e a página só mostra "404 - Page not found". A IA da Busca inteligente adivinhou o endereço errado.
- O site certo é **`www.sitionovodotocantins.to.gov.br`**. Ele abre normalmente e tem:
  - Diário Oficial: `/diariooficial`
  - Licitações: `/licitacao`, além de "licitações" e "licitações SICAP"
- A Linkfy também não consegue ler o endereço errado, pelo mesmo motivo do certificado.

## O que muda
1. **Erro de certificado e de "site não existe" passam a acionar a correção automática**, como já acontece com o 404. O Radar tenta, nesta ordem:
   - o mesmo endereço com e sem "www";
   - variações do nome oficial do município montadas a partir do cadastro do IBGE (ex.: `sitionovodotocantins.to.gov.br`, `www.sitionovodotocantins.to.gov.br`). Só aceita a variação se o título da página mencionar o município;
   - dentro do site encontrado, o link de Licitações ou do Diário Oficial (conforme o tipo da fonte).
   
   Encontrando o endereço, a fonte é atualizada e a situação mostra "endereço corrigido automaticamente".
2. **Busca inteligente**: antes de sugerir um endereço, o Radar testa também essas variações do nome oficial e troca a sugestão da IA pelo endereço que realmente funciona. A situação mostra "Confirmada (endereço corrigido)".
3. **Mensagens claras em Fontes**: "certificado do site inválido — endereço provavelmente errado" em vez do texto técnico.
4. **Leitura parecida com navegador**: o Radar passa a se identificar como navegador comum (alguns sites, como o de Sítio Novo, recusam acessos que não parecem navegador, com "406 Not Acceptable").
5. O botão **"Corrigir endereços quebrados"** passa a corrigir também as fontes com erro de certificado ou de conexão, não só as com 404.

## Detalhes técnicos
- `match.ts`: função pura `variacoesDominio(nomeMunicipio, uf)` com testes ("Sítio Novo do Tocantins"/TO → inclui `sitionovodotocantins.to.gov.br`, `www.sitionovodotocantins.to.gov.br`, `sitionovo.to.gov.br`; remove acentos, espaços e conectivos opcionais).
- `radar-pnae`: `baixar` com User-Agent de Chrome + `Accept`/`Accept-Language`. Em `processarFonte`, tratar `invalid peer certificate|dns error|Connect` como reparável. `descobrirPaginaLicitacao` passa a receber o município, testar `variacoesDominio` (título contém o nome normalizado) e escolher o link por tipo (`diario_oficial` → /diario; senão /licitac). `verificarUrl` em `mapearRaio` usa o mesmo reparo.
- `reparar_fontes`: filtro `ultimo_status` com 404, certificado ou "error sending request".
- Teste real: reparo da fonte de Sítio Novo deve resultar em `https://www.sitionovodotocantins.to.gov.br/diariooficial`.
