# Corrigir todos os sites com erro no Radar PNAE

## Situação atual (44 sites ativos)
- 2 funcionando com chamadas, 1 portal sequencial funcionando
- 22 lidos sem chamadas encontradas (funcionam, só não há edital agora)
- 5 com erro 404, 1 "site não encontrado", 2 com erro de conexão/certificado
- 5 "precisa de página de licitações" (só a página inicial cadastrada)
- 4 "site carrega só no navegador" (portal que monta a lista no navegador)
- 2 com 404 já cobertos pelo PNCP

## O que será feito
1. **Reparo automático ao buscar**: ao rodar "Buscar agora", qualquer site com 404, certificado, DNS ou conexão é reparado na hora (variações de endereço da prefeitura, com e sem www), sem precisar clicar em "Corrigir endereços".
2. **Encontrar a página de licitações**: para os 5 que só têm a página inicial, procurar links de Licitações, Chamada Pública, Diário Oficial e Transparência, e também testar endereços comuns (`/licitacao`, `/licitacoes`, `/diariooficial`, `/transparencia`). Ativar a varredura sequencial (como em Ananás) quando o site usa `/licitacao/<número>`.
3. **Sites que só carregam no navegador**: ler esses sites pela Linkfy (que abre a página como um navegador) e, quando o portal for de fornecedor conhecido (ex.: transparência de Araguaína), usar o endereço de dados que a própria página chama.
4. **Sites sem solução**: se nada funcionar, marcar como "sem site legível — coberto pelo PNCP" (quando o município tem chamadas no PNCP) ou "revise o endereço", com campo para colar o endereço correto e testar na hora.
5. **Painel de saúde em Fontes monitoradas**: contadores por situação (funcionando, sem chamadas, corrigido, com erro) e filtro "Só com erro", mais botão "Corrigir e testar todos" que roda em lotes com progresso.
6. **Monitoramento contínuo**: a busca diária refaz o reparo dos que falharam e registra data da última leitura bem-sucedida; aviso no Radar se um site ficar mais de 7 dias sem ler.

## Detalhes técnicos
- Edge `radar-pnae`: chamar `descobrirPaginaLicitacao` dentro de `processarFonte` para todos os erros; nova lista de caminhos comuns; detecção de padrão `/licitacao/\d+` → `varrerPortalSequencial`; fallback Linkfy para "só no navegador"; ação `reparar_e_testar` em lotes de 4.
- Coluna nova `radar_fontes.ultima_leitura_ok` (timestamp).
- Regras puras novas (caminhos candidatos, classificação de status) em `match.ts` com testes.
- Frontend: resumo/filtro/botão em Fontes monitoradas; edição de endereço com "Testar agora".
