import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://esm.sh/zod@3';
import {
  blockDivergentFiscalSequence,
  confirmAuthorizedFiscalSequence,
  NFE_DUPLICITY_REASON,
  duplicityDetails,
  isNfeDuplicity,
  json,
  requireOrgAccess,
  notaasFetch,
  notaasKey,
  mapNotaasStatus,
} from '../_shared/notaas.ts';
import { checkLimit } from '../_shared/usage.ts';

const EnderecoSchema = z.object({
  logradouro: z.string().max(120).optional(),
  numero: z.string().max(60).optional(),
  complemento: z.string().max(120).optional(),
  bairro: z.string().max(120).optional(),
  cidade: z.string().max(120).optional(),
  codigo_municipio: z.union([z.string(), z.number()]).optional(),
  uf: z.string().length(2).optional(),
  cep: z.string().max(9).optional(),
});

const DestinatarioSchema = z.object({
  nome: z.string().min(2).max(120),
  cpf: z.string().regex(/^\d{11}$/).optional(),
  cnpj: z.string().regex(/^\d{14}$/).optional(),
  ie: z.string().max(20).optional(),
  email: z.string().email().max(120).optional(),
  telefone: z.string().max(20).optional(),
  endereco: EnderecoSchema.optional(),
});

const ItemSchema = z.object({
  codigo: z.string().max(60).optional(),
  descricao: z.string().min(1).max(120),
  ncm: z.string().regex(/^\d{8}$/).optional(),
  cfop: z.string().regex(/^\d{4}$/).optional(),
  unidade: z.string().max(6).optional(),
  quantidade: z.number().positive().default(1),
  valor_unitario: z.number().nonnegative().optional(),
  valor_total: z.number().positive(),
  cst: z.string().max(3).optional(),
  csosn: z.string().max(3).optional(),
  aliquota_icms: z.number().nonnegative().optional(),
  cst_ibscbs: z.string().regex(/^\d{3}$/).optional(),
  cclasstrib: z.string().regex(/^\d{6}$/).optional(),
});

const PagamentoSchema = z.object({
  tipo: z.string().min(2).max(2).default('01'),
  valor: z.number().nonnegative(),
  descricao: z.string().max(60).optional(),
});

const ServicoSchema = z.object({
  descricao: z.string().min(1).max(2000),
  codigo: z.string().max(10).optional(),
  codigo_municipal: z.string().max(10).optional(),
  aliquota_iss: z.number().nonnegative().optional(),
  iss_retido: z.boolean().optional(),
  valor_total: z.number().positive(),
  competencia: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  informacoes_complementares: z.string().max(2000).optional(),
});

const PayloadSchema = z.object({
  organization_id: z.string().uuid(),
  tipo: z.enum(['nfe', 'nfce', 'nfse']).default('nfe'),
  natureza_operacao: z.string().min(1).max(60).default('Venda de mercadoria'),
  destinatario: DestinatarioSchema,
  items: z.array(ItemSchema).optional(),
  pagamentos: z.array(PagamentoSchema).optional(),
  servico: ServicoSchema.optional(),
  presenca_comprador: z.number().int().optional(),
  indicador_intermediador: z.number().int().optional(),
  finalidade: z.number().int().min(1).max(4).default(1),
  consumidor_final: z.number().int().min(0).max(1).optional(),
  informacoes_complementares: z.string().max(5000).optional(),
  source_type: z.enum(['venda_avulsa', 'pedido_catalogo', 'pedido_whatsapp', 'contrato_pnae', 'contrato_paa']).optional(),
  source_id: z.string().uuid().optional(),
  validar_sequencia_bloqueada: z.boolean().optional().default(false),
});

/**
 * Normaliza texto livre para o XML fiscal: remove caracteres de controle,
 * colapsa espaços/quebras de linha e devolve undefined quando fica vazio.
 */
function sanitizeXmlText(value?: string | null, maxLength = 5000): string | undefined {
  if (!value) return undefined;
  const cleaned = value
    // deno-lint-ignore no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[<>&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}


Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  try {
    if (!notaasKey()) return json({ error: 'NOTAAS_API_KEY não configurada' }, 400);

    const rawBody = await req.json();
    const parsed = PayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return json({ error: 'Dados inválidos', details: parsed.error.flatten() }, 400);
    }
    const body = parsed.data;

    const access = await requireOrgAccess(req, body.organization_id);
    if ('error' in access) return access.error;
    const { supabase, user } = access;
    const bloqueioUso = await checkLimit(supabase, body.organization_id, 'notaas');
    if (bloqueioUso) return json({ error: bloqueioUso }, 403);

    const { data: config } = await supabase
      .from('organization_nfe_configs')
      .select('*')
      .eq('organization_id', body.organization_id)
      .maybeSingle();

    if (!config) {
      return json({ error: 'Configuração fiscal não encontrada para esta organização' }, 400);
    }

    const sequenceBlocked = body.tipo === 'nfe'
      ? config.sequencia_nfe_bloqueada
      : body.tipo === 'nfce'
        ? config.sequencia_nfce_bloqueada
        : false;
    const isControlledSequenceValidation = body.tipo === 'nfe' && body.validar_sequencia_bloqueada;
    if (sequenceBlocked && !isControlledSequenceValidation) {
      const prefix = body.tipo === 'nfce' ? 'sequencia_nfce' : 'sequencia_nfe';
      return json({
        error: 'Emissão bloqueada por divergência na sequência da Notaas',
        code: 'NOTAAS_SEQUENCE_LOCKED',
        details: {
          detail: config[`${prefix}_motivo`] || 'Ajuste o último número no projeto fiscal da Notaas antes de emitir novamente.',
          action: 'Na Notaas, ajuste a numeração do projeto fiscal e depois desbloqueie a emissão na Configuração Fiscal.',
        },
      }, 409);
    }
    if (body.validar_sequencia_bloqueada && body.tipo !== 'nfe') {
      return json({ error: 'A validação controlada está disponível apenas para NF-e' }, 400);
    }

    // Pré-validação dos dados do emitente exigidos pelo provedor
    const faltantes: string[] = [];
    if (!config.razao_social) faltantes.push('Razão social');
    if (!config.cnpj) faltantes.push('CNPJ');
    if (!config.endereco) faltantes.push('Endereço');
    if (!config.numero) faltantes.push('Número do endereço');
    if (!config.bairro) faltantes.push('Bairro');
    if (!config.municipio) faltantes.push('Município');
    if (!config.uf) faltantes.push('UF');
    if (!config.cep) faltantes.push('CEP');
    if (String(config.crt || '1') === '3' && !config.ie) {
      faltantes.push('Inscrição Estadual (obrigatória para CRT 3 - Regime Normal)');
    }
    if (faltantes.length > 0) {
      return json({
        error: 'Cadastro fiscal do emitente incompleto',
        details: {
          detail: `Preencha na aba Configuração: ${faltantes.join(', ')}. Esses mesmos dados também precisam estar completos no cadastro da empresa na Notaas.`,
          campos: faltantes,
        },
      }, 400);
    }

    const infoComplementares = sanitizeXmlText(body.informacoes_complementares);

    const isNfse = body.tipo === 'nfse';
    const modelo = body.tipo === 'nfce' ? 65 : 55;
    const serie = body.tipo === 'nfce' ? (config.serie_nfce || '1') : (config.serie || '1');

    // A numeração fiscal é atribuída pela Notaas. Esta referência serve apenas para correlação.
    const referencia = `${body.tipo}-${serie}-${crypto.randomUUID()}`;


    let providerPath = '';
    let providerPayload: any = {};
    let total_value = 0;

    if (isNfse) {
      if (!body.servico) return json({ error: 'Informe os dados do serviço para NFS-e' }, 400);
      total_value = body.servico.valor_total;
      providerPath = '/emitir';
      providerPayload = {
        tomador: {
          nome: body.destinatario.nome,
          cnpj: body.destinatario.cnpj,
          cpf: body.destinatario.cpf,
          email: body.destinatario.email,
          telefone: body.destinatario.telefone?.replace(/\D/g, ''),
          endereco: body.destinatario.endereco
            ? {
                logradouro: body.destinatario.endereco.logradouro,
                numero: body.destinatario.endereco.numero,
                complemento: body.destinatario.endereco.complemento,
                bairro: body.destinatario.endereco.bairro,
                cidade: body.destinatario.endereco.cidade,
                uf: body.destinatario.endereco.uf,
                cep: body.destinatario.endereco.cep?.replace(/\D/g, ''),
              }
            : undefined,
        },
        servico: {
          descricao: body.servico.descricao,
          codigo: body.servico.codigo || config.nfse_codigo_servico || undefined,
          codigoServico: body.servico.codigo_municipal || config.nfse_codigo_municipal || undefined,
          informacoesComplementares:
            sanitizeXmlText(body.servico.informacoes_complementares, 2000) ?? infoComplementares,
        },
        valores: {
          total: total_value,
          aliquotaIss: body.servico.aliquota_iss ?? Number(config.nfse_aliquota_iss || 0),
          issRetido: body.servico.iss_retido ?? Boolean(config.nfse_iss_retido),
        },
        competencia: body.servico.competencia || new Date().toISOString().slice(0, 7),
        referencia,
      };
    } else {
      const items = body.items || [];
      if (items.length === 0) return json({ error: 'Informe ao menos um item' }, 400);
      total_value = items.reduce((sum, i) => sum + Number(i.valor_total), 0);

      const usaCsosn = ['1', '4'].includes(String(config.crt || '1'));
      const endereco = body.destinatario.endereco;
      const aliquotaIbsEstadual = Number(config.aliquota_ibs_estadual ?? 0.1);
      const aliquotaIbsMunicipal = Number(config.aliquota_ibs_municipal ?? 0);
      const aliquotaCbs = Number(config.aliquota_cbs ?? 0.9);
      const aliquotasIbsCbs = [aliquotaIbsEstadual, aliquotaIbsMunicipal, aliquotaCbs];

      if (aliquotasIbsCbs.some((aliquota) => !Number.isFinite(aliquota) || aliquota < 0)) {
        return json({
          error: 'Configuração IBS/CBS inválida',
          details: {
            detail: 'Revise as alíquotas de IBS estadual, IBS municipal e CBS na aba Configuração.',
          },
        }, 400);
      }

      const fiscalItems = items.map((item, index) => {
        const cst = String(item.cst_ibscbs || config.cst_ibscbs_padrao || '000').trim();
        const cClassTrib = String(item.cclasstrib || config.cclasstrib_padrao || '000001').trim();
        return { index, cst, cClassTrib };
      });
      const itemFiscalInvalido = fiscalItems.find(
        ({ cst, cClassTrib }) => !/^\d{3}$/.test(cst) || !/^\d{6}$/.test(cClassTrib),
      );

      if (itemFiscalInvalido) {
        return json({
          error: 'Dados IBS/CBS inválidos',
          details: {
            detail: `O item ${itemFiscalInvalido.index + 1} precisa ter CST com 3 dígitos e cClassTrib com 6 dígitos.`,
            item: itemFiscalInvalido.index + 1,
          },
        }, 400);
      }

      // Valida CFOP e CST/CSOSN de cada item antes de enviar ao provedor.
      for (let i = 0; i < items.length; i++) {
        const cfop = String(items[i].cfop || config.cfop_padrao || '5101').trim();
        if (!/^\d{4}$/.test(cfop)) {
          return json({
            error: 'CFOP inválido',
            details: { detail: `O item ${i + 1} está sem CFOP válido (4 dígitos). Preencha na aba Dados Fiscais ou defina o CFOP padrão na aba Configuração.` },
          }, 400);
        }
        if (usaCsosn) {
          const csosn = String(items[i].csosn || config.csosn_padrao || '400').trim();
          if (!/^\d{3}$/.test(csosn)) {
            return json({
              error: 'CSOSN inválido',
              details: { detail: `O item ${i + 1} está sem CSOSN válido (3 dígitos). Preencha na aba Dados Fiscais ou defina o CSOSN padrão na aba Configuração.` },
            }, 400);
          }
        }
      }


      providerPayload = {
        modelo,
        serie: Number(serie),

        naturezaOperacao: body.natureza_operacao,
        finalidade: body.finalidade,
        consumidorFinal: body.consumidor_final ?? (modelo === 65 ? 1 : undefined),
        presencaComprador: body.presenca_comprador ?? (modelo === 65 ? 1 : 1),
        indicadorIntermediador: body.indicador_intermediador,
        dest: {
          cnpj: body.destinatario.cnpj,
          cpf: body.destinatario.cpf,
          nome: body.destinatario.nome,
          ie: body.destinatario.ie || undefined,
          email: body.destinatario.email || undefined,
          endereco: endereco
            ? {
                logradouro: endereco.logradouro,
                numero: endereco.numero || 'SN',
                complemento: endereco.complemento,
                bairro: endereco.bairro,
                codigoMunicipio: endereco.codigo_municipio ? Number(endereco.codigo_municipio) : undefined,
                cidade: endereco.cidade,
                uf: endereco.uf,
                cep: endereco.cep?.replace(/\D/g, ''),
              }
            : undefined,
        },
        items: items.map((item, index) => {
          const cfop = String(item.cfop || config.cfop_padrao || '5101').trim();
          if (!/^\d{4}$/.test(cfop)) {
            throw new Error(`O item ${index + 1} está sem CFOP válido (4 dígitos). Preencha em Dados Fiscais ou na aba Configuração.`);
          }
          const base: any = {
            codigo: item.codigo || 'PRD001',
            descricao: item.descricao,
            ncm: item.ncm || '00000000',
            cfop,
            unidade: item.unidade || 'UN',
            quantidade: item.quantidade,
            valorUnitario: item.valor_unitario ?? Number(item.valor_total) / Number(item.quantidade || 1),
            valorTotal: item.valor_total,
          };
          const { cst: cstIbsCbs, cClassTrib } = fiscalItems[index];
          base.ibscbs = {
            cst: cstIbsCbs,
            cClassTrib,
            aliquotaIbsEstadual,
            aliquotaIbsMunicipal,
            aliquotaCbs,
          };
          if (usaCsosn) {
            const csosn = String(item.csosn || config.csosn_padrao || '400').trim();
            if (!/^\d{3}$/.test(csosn)) {
              throw new Error(`O item ${index + 1} está sem CSOSN válido (3 dígitos). Preencha em Dados Fiscais ou na aba Configuração.`);
            }
            base.csosn = csosn;
            // Simples Nacional: nunca destacar ICMS na nota.
            delete base.cst;
            delete base.aliquotaIcms;
          } else {
            base.cst = item.cst || config.cst_padrao || '00';
            if (item.aliquota_icms !== undefined) base.aliquotaIcms = item.aliquota_icms;
          }
          return base;
        }),

        pagamentos: (body.pagamentos && body.pagamentos.length > 0
          ? body.pagamentos
          : [{ tipo: '01', valor: total_value }]
        ).map((p) => ({
          tipoPagamento: p.tipo,
          valor: p.valor,
          descricaoPagamento: p.tipo === '99' ? (p.descricao || 'Outros') : undefined,
        })),
        ...(infoComplementares ? { infCpl: infoComplementares } : {}),
      };
      providerPath = '/nfe/emitir';
    }

    console.log('[nfe-emissao] Enviando para Notaas', providerPath, JSON.stringify(providerPayload));

    // Serializa emissões fiscais: uma nova nota só é liberada após o retorno da SEFAZ.
    if (!isNfse) {
      const prefix = body.tipo === 'nfce' ? 'sequencia_nfce' : 'sequencia_nfe';
      let claimQuery = supabase
        .from('organization_nfe_configs')
        .update({
          [`${prefix}_bloqueada`]: true,
          [`${prefix}_motivo`]: isControlledSequenceValidation
            ? `Validação controlada em andamento: aguardando a Notaas comprovar NF-e ${config.sequencia_nfe_proximo_numero_confirmado || config.proximo_numero_nfe}, série ${config.sequencia_nfe_serie_confirmada || config.serie}.`
            : 'Aguardando a Notaas/SEFAZ confirmar a tentativa fiscal em processamento.',
        })
        .eq('organization_id', body.organization_id)
        .eq(`${prefix}_bloqueada`, isControlledSequenceValidation);
      if (isControlledSequenceValidation) {
        claimQuery = claimQuery.eq(`${prefix}_motivo`, config[`${prefix}_motivo`]);
      }
      const { data: claimedSequence, error: pendingLockError } = await claimQuery
        .select('organization_id')
        .maybeSingle();
      if (pendingLockError) {
        return json({ error: 'Não foi possível reservar a sequência fiscal', details: pendingLockError.message }, 500);
      }
      if (!claimedSequence) {
        return json({ error: 'Já existe uma emissão fiscal ou validação de sequência aguardando confirmação da Notaas/SEFAZ' }, 409);
      }
    }

    const { res, body: providerResponse, text } = await notaasFetch(providerPath, {
      method: 'POST',
      body: JSON.stringify(providerPayload),
    });

    console.log('[nfe-emissao] Resposta Notaas', res.status, text);

    const duplicidade = isNfeDuplicity(providerResponse, text);

    if (duplicidade) {
      const reason = NFE_DUPLICITY_REASON;
      await blockDivergentFiscalSequence(
        supabase,
        body.organization_id,
        reason,
        body.tipo === 'nfce' ? 'nfce' : 'nfe',
        providerResponse,
      );

      return json(
        {
          error: 'Duplicidade de numeração (cStat 539)',
          cstat: '539',
          code: 'NOTAAS_SEQUENCE_DIVERGENT',
          details: {
            detail: reason,
            sequence: duplicityDetails(providerResponse),
          },
        },
        409,
      );
    }

    if (!res.ok && res.status !== 202) {
      if (!isNfse) {
        const prefix = body.tipo === 'nfce' ? 'sequencia_nfce' : 'sequencia_nfe';
        await supabase.from('organization_nfe_configs').update({
          [`${prefix}_bloqueada`]: isControlledSequenceValidation,
          [`${prefix}_motivo`]: isControlledSequenceValidation
            ? 'A validação não recebeu uma resposta fiscal conclusiva da Notaas. A emissão permanece bloqueada.'
            : null,
        }).eq('organization_id', body.organization_id);
      }
      return json(
        {
          error: 'Falha ao emitir nota no provedor',
          status: res.status,
          details: providerResponse,
        },
        res.status,
      );
    }


    const providerInvoiceId = providerResponse?.invoiceId || providerResponse?.id || null;
    const nfeStatus = mapNotaasStatus(providerResponse?.status || 'queued');

    if (!isNfse && nfeStatus === 'autorizada') {
      await confirmAuthorizedFiscalSequence(
        supabase,
        body.organization_id,
        body.tipo === 'nfce' ? 'nfce' : 'nfe',
        providerResponse,
      );
    }

    const { data: doc, error: docError } = await supabase
      .from('nfe_documents')
      .insert({
        organization_id: body.organization_id,
        status: nfeStatus,
        tipo_documento_fiscal: body.tipo,
        modelo: isNfse ? null : modelo,
        numero: providerResponse?.nNf || null,
        serie,
        natureza_operacao: isNfse ? (body.servico?.descricao || 'Prestação de serviço').slice(0, 60) : body.natureza_operacao,
        data_emissao: new Date().toISOString(),
        tipo_operacao: 'saida',
        finalidade: ['normal', 'complementar', 'ajuste', 'devolucao'][body.finalidade - 1],
        destinatario: body.destinatario,
        total_value,
        provider: 'notaas',
        provider_invoice_id: providerInvoiceId,
        provider_request_id: referencia,
        provider_response: {
          ...providerResponse,
          fiscal_request: isNfse
            ? undefined
            : providerPayload.items.map((item: any) => ({
                codigo: item.codigo,
                ibscbs: item.ibscbs,
              })),
        },
        source_type: body.source_type || null,
        source_id: body.source_id || null,
        observacoes_fiscais: infoComplementares ?? null,
        created_by: user.id,
      })
      .select()
      .single();

    if (docError) {
      console.error('[nfe-emissao] Erro ao salvar documento:', docError);
      if (!isNfse) {
        const prefix = body.tipo === 'nfce' ? 'sequencia_nfce' : 'sequencia_nfe';
        await supabase.from('organization_nfe_configs').update({
          [`${prefix}_motivo`]: 'A Notaas recebeu a emissão, mas o Agronexo não conseguiu registrar o documento. Sincronize antes de tentar novamente.',
        }).eq('organization_id', body.organization_id);
      }
      return json({ error: 'Erro ao salvar nota no banco', details: docError.message }, 500);
    }

    if (!isNfse && body.items) {
      const itemsToInsert = body.items.map((item, index) => ({
        nfe_document_id: doc.id,
        codigo: item.codigo || 'PRD001',
        descricao: item.descricao,
        ncm: item.ncm || null,
        cfop: item.cfop || config.cfop_padrao || '5102',
        unidade: item.unidade || 'UN',
        quantidade: item.quantidade,
        valor_unitario: item.valor_unitario ?? Number(item.valor_total) / Number(item.quantidade || 1),
        valor_total: item.valor_total,
        impostos: {
          cst: item.cst,
          csosn: item.csosn,
          aliquota_icms: item.aliquota_icms,
          cst_ibscbs: item.cst_ibscbs || (config as any).cst_ibscbs_padrao || '000',
          cclasstrib: item.cclasstrib || (config as any).cclasstrib_padrao || '000001',
          aliquota_ibs_estadual: providerPayload.items[index]?.ibscbs?.aliquotaIbsEstadual,
          aliquota_ibs_municipal: providerPayload.items[index]?.ibscbs?.aliquotaIbsMunicipal,
          aliquota_cbs: providerPayload.items[index]?.ibscbs?.aliquotaCbs,
        },
      }));
      const { error: itemsError } = await supabase.from('nfe_document_items').insert(itemsToInsert);
      if (itemsError) console.error('[nfe-emissao] Erro ao salvar itens:', itemsError);
    } else if (isNfse && body.servico) {
      const { error: itemsError } = await supabase.from('nfe_document_items').insert({
        nfe_document_id: doc.id,
        codigo: body.servico.codigo || config.nfse_codigo_servico || 'SERV',
        descricao: body.servico.descricao.slice(0, 120),
        unidade: 'UN',
        quantidade: 1,
        valor_unitario: total_value,
        valor_total: total_value,
        impostos: { aliquota_iss: body.servico.aliquota_iss ?? config.nfse_aliquota_iss },
      });
      if (itemsError) console.error('[nfe-emissao] Erro ao salvar item de serviço:', itemsError);
    }

    return json({
      success: true,
      document: doc,
      provider_status: providerResponse?.status,
      sequence_validation: isControlledSequenceValidation
        ? { pending: nfeStatus !== 'autorizada', expected_number: config.sequencia_nfe_proximo_numero_confirmado || config.proximo_numero_nfe, expected_serie: config.sequencia_nfe_serie_confirmada || config.serie }
        : undefined,
    });
  } catch (err: any) {
    console.error('[nfe-emissao] Erro:', err);
    return json({ error: 'Erro interno ao emitir nota', details: err.message }, 500);
  }
});
