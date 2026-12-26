# Corrigir análise de editais do CODEAGRO no Radar PNAE

## O que foi encontrado
- O leitor de páginas (Linkfy) está recusando a chave: o registro mostra "Token de API inválido" (401). Por isso o edital completo não é lido e aparecem "arquivo não processado", datas e itens "não identificados" e aderência 0%.
- "Município Nantes não está na lista de atendimento": o perfil de atuação da cooperativa não inclui Nantes/SP. É um aviso correto segundo as regras, não uma falha.

## Passos
1. Pedir a nova chave do Linkfy (LINKFY_API_TOKEN) para substituir a atual inválida.
2. Ler o PDF do edital diretamente quando o link for um arquivo PDF, sem depender do Linkfy, para que itens, quantidades e datas sejam extraídos mesmo se o leitor falhar.
3. Mostrar na tela um aviso claro quando a leitura do edital falhar ("não foi possível ler o arquivo do edital"), em vez de dados vazios.
4. Reanalisar o edital de Nantes e conferir itens, datas e aderência.

## Detalhes técnicos
- Edge `radar-pnae`: em `linkfy()`/análise, se a URL ou o Content-Type for PDF, baixar e extrair texto com `npm:unpdf`; Linkfy fica como alternativa para páginas HTML.
- Registrar a falha de leitura em `radar_chamadas` (campo de pendências já existente) para exibir o aviso.
- Nantes: para incluir, adicionar o município/raio no perfil do Radar (ação do usuário).
