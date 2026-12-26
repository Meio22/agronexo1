# Radar PNAE da Cooperativa

Novo módulo no sistema da cooperativa (menu "Radar PNAE") que encontra chamadas públicas, lê editais, compara com a produção e prepara rascunho de projeto de venda — sempre para revisão humana, nunca envia proposta sozinho.

## O que o usuário verá

1. **Perfil de atuação** — UF e municípios atendidos, produtos com sinônimos e unidades, volume disponível por mês, calendário de safra, capacidade de entrega/beneficiamento, documentos e certificações que a cooperativa possui. Aproveita produtos e calendário produtivo já cadastrados.
2. **Fontes** — PNCP (automático) + lista editável de portais oficiais (prefeituras, estado, IFs). Botão "Buscar agora" e varredura diária automática.
3. **Oportunidades** — lista priorizada com status (aberta, retificada, encerrada, resultado), prazo com alerta, nota de aderência, motivo e bloqueios.
4. **Detalhe da chamada** — dados extraídos com evidência (arquivo/página/trecho), itens, documentos exigidos, histórico de versões/retificações, comparação item a item (compatível / parcial / incompatível / revisão necessária) e pendências.
5. **Minuta do projeto de venda + checklist** — gerada só com fatos confirmados, campos ausentes como [PREENCHER], volumes nunca acima do confirmado; exportável em DOCX/PDF.
6. **Alertas** — sino do sistema e, opcionalmente, WhatsApp de automação para nova oportunidade, prazo próximo e mudança de condições.

## Fluxo

```text
PNCP / portais / busca web (pista)
   -> coleta + deduplicação + versão (hash)
   -> extração de texto (Linkfy p/ páginas, parser/OCR p/ PDF-DOCX)
   -> IA "extrair" (JSON com evidências)
   -> regras eliminatórias + IA "comparar"
   -> IA "rascunhar" -> revisão humana
```

## Detalhes técnicos

- **Tabelas** (todas com `organization_id` + RLS): `radar_perfil`, `radar_produtos` (sinônimos, unidade, volume por período, equivalências), `radar_fontes`, `radar_chamadas` (chave PNCP ou órgão+número+ano+município, status), `radar_chamada_versoes` (url, data, hash, texto, resposta bruta), `radar_extracoes` (JSON do esquema do documento), `radar_comparacoes`, `radar_minutas`, `radar_execucoes` (cursor da última varredura).
- **Edge functions**:
  - `radar-pncp-sync`: `/v1/contratacoes/proposta` (abertas) e `/publicacao` + `/atualizacao` por UF/município, paginação, cursor com janela de re-consulta de 3 dias, filtro de termos PNAE/agricultura familiar; códigos de modalidade configuráveis.
  - `radar-portal-sync`: monitora portais cadastrados (sitemap/RSS ou página), diff de links e arquivos.
  - `radar-extract`: Linkfy `POST https://api.linkfyapi.com/api/text/extract-web-info` (segredo `LINKFY_API_TOKEN`, já usado no CRM) com cache por hash; PDF/DOCX baixados e guardados no storage, texto por página.
  - `radar-ai`: prompt-base do documento literalmente como system prompt, tarefas `extrair`/`comparar`/`rascunhar`, via Lovable AI (Gemini, bom para documentos longos), resposta validada com Zod; campo crítico sem evidência é descartado e vira pendência.
  - Busca web como rede de segurança só gera "pista" para confirmação manual.
- **Agendamento**: `pg_cron` diário chamando as funções de sincronização por organização.
- **Comparação**: regras determinísticas primeiro (região, período, documentos/certificações), depois aderência por produto/volume/logística; semelhança de nome = "revisão necessária".
- **Normas**: tabela de checklist versionada por vigência (Res. FNDE 4/2026 e alteração 17/2026).

## Fora do MVP / pendências
- OCR de PDFs digitalizados: no MVP usa a leitura de documentos da IA; OCR dedicado depois, se necessário.
- Confirmar que `api.linkfyapi.com` é o host válido para o token atual (testo na implementação).
- Envio de proposta permanece manual.
