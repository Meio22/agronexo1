# Avaliação do AgroConecta: melhorias e falhas de uso

## O que encontrei (verificado agora)
- **Segurança do banco:** 59 alertas. 24 funções internas podem ser chamadas sem login; 7 funções sem proteção de caminho; 2 tabelas trancadas sem regra; proteção contra senhas vazadas desligada; banco com atualização de segurança pendente.
- **Telas muito grandes:** Diretrizes PNAE (2.000 linhas), Produção (1.400), Membros (875). Isso deixa o carregamento lento e facilita erros.
- **Código pouco verificado:** 65 arquivos sem checagem de tipos e 60 mensagens de depuração esquecidas.
- **Sem erros de tela registrados** na sua última sessão.

## Falhas de uso já conhecidas (pendentes de vocês)
- Notaas ainda com CRT 3 (as notas podem sair com ICMS 12%).
- Nenhum produto tem volume mensal, por isso o Radar não calcula a proposta possível.
- "Corrigir e testar todos" nas Fontes ainda não foi rodado.

## Plano proposto
1. **Segurança:** remover o acesso público das funções internas, corrigir as funções sem proteção e as 2 tabelas, e pedir que vocês liguem a proteção de senhas vazadas.
2. **Painel de pendências:** um aviso no início mostrando o que falta configurar (CRT, volumes, membros sem CPF/CAF, fontes com erro), com o link de cada item.
3. **Velocidade:** carregar cada página só quando ela for aberta e dividir as 3 telas maiores.
4. **Confiabilidade:** mensagens de erro claras em português nos formulários de NF-e, Membros e Projeto de venda; tirar as mensagens de depuração.
5. **Teste de ponta a ponta** com login nos fluxos principais (emitir nota, cadastrar membro, Radar, projeto de venda). Hoje isso não é possível sem uma sessão.

## Detalhes técnicos
- Migration: `REVOKE EXECUTE ... FROM anon, authenticated` nas SECURITY DEFINER não usadas pelo cliente, `SET search_path = public` e policies para as 2 tabelas.
- `React.lazy` nas rotas; dividir `PnaeGuidelines`, `Production` e `Members` em subcomponentes.
- Reduzir os `as any` nos módulos fiscais primeiro.
