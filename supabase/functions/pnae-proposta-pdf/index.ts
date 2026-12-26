import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCaller } from "../_shared/callerAuth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-pnae-token',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const __caller = await getCaller(req);
    if (!__caller) return new Response(JSON.stringify({ error: 'Sessão expirada. Entre novamente.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { proposta_id } = await req.json();
    if (!proposta_id) {
      return new Response(JSON.stringify({ error: 'proposta_id é obrigatório' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch proposta
    const { data: proposta } = await supabase
      .from('pnae_propostas')
      .select('*')
      .eq('id', proposta_id)
      .single();

    if (!proposta) {
      return new Response(JSON.stringify({ error: 'Proposta não encontrada' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch cooperativa
    const { data: coop } = await supabase
      .from('pnae_cooperativas')
      .select('*')
      .eq('id', proposta.cooperativa_id)
      .single();

    // Fetch edital + prefeitura
    const { data: edital } = await supabase
      .from('pnae_editais')
      .select('*')
      .eq('id', proposta.edital_id)
      .single();

    let prefeitura = null;
    if (edital?.prefeitura_id) {
      const { data: pref } = await supabase
        .from('pnae_prefeituras')
        .select('*')
        .eq('id', edital.prefeitura_id)
        .single();
      prefeitura = pref;
    }

    // Fetch itens
    const { data: itens } = await supabase
      .from('pnae_proposta_itens')
      .select('*, pnae_edital_itens(nome_produto, unidade, preco_teto)')
      .eq('proposta_id', proposta_id);

    // Build HTML for PDF
    const itensRows = (itens || []).map((item: any, idx: number) => {
      const nome = item.pnae_edital_itens?.nome_produto || '-';
      const unidade = item.pnae_edital_itens?.unidade || 'kg';
      const qty = Number(item.quantidade_ofertada);
      const preco = Number(item.preco_ofertado);
      const total = qty * preco;
      const crono = item.cronograma_entrega || '-';
      return `<tr>
        <td>${idx + 1}</td>
        <td>${nome}</td>
        <td>${unidade}</td>
        <td>${qty}</td>
        <td>R$ ${preco.toFixed(2)}</td>
        <td>R$ ${total.toFixed(2)}</td>
        <td>${crono}</td>
      </tr>`;
    }).join('');

    const valorTotal = (itens || []).reduce((sum: number, i: any) =>
      sum + Number(i.quantidade_ofertada) * Number(i.preco_ofertado), 0);

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: Arial, sans-serif; font-size: 11px; margin: 40px; color: #333; }
  h1 { text-align: center; font-size: 14px; margin-bottom: 4px; }
  h2 { text-align: center; font-size: 12px; font-weight: normal; margin-bottom: 20px; }
  h3 { font-size: 12px; background: #e5e7eb; padding: 6px 10px; margin: 16px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  td, th { border: 1px solid #999; padding: 4px 6px; text-align: left; font-size: 10px; }
  th { background: #f3f4f6; font-weight: bold; }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; }
  .info-grid td { border: 1px solid #999; padding: 3px 6px; }
  .declaration { margin-top: 24px; font-size: 10px; line-height: 1.6; }
  .signature { margin-top: 60px; text-align: center; }
  .signature-line { border-top: 1px solid #333; width: 300px; margin: 0 auto; padding-top: 4px; }
</style>
</head>
<body>
  <h1>PROJETO DE VENDA DE GÊNEROS ALIMENTÍCIOS DA AGRICULTURA FAMILIAR</h1>
  <h2>MODELO A — GRUPO FORMAL</h2>

  <h3>I — IDENTIFICAÇÃO DOS FORNECEDORES / GRUPO FORMAL</h3>
  <table>
    <tr><td><strong>Nome do Proponente</strong></td><td colspan="3">${coop?.nome || '-'}</td></tr>
    <tr><td><strong>CNPJ</strong></td><td>${coop?.cnpj || '-'}</td><td><strong>DAP Jurídica Nº</strong></td><td>${coop?.dap_numero || '-'}</td></tr>
    <tr><td><strong>Endereço</strong></td><td colspan="3">${coop?.endereco || '-'}</td></tr>
    <tr><td><strong>Município/UF</strong></td><td>${coop?.municipio || '-'}/${coop?.estado || '-'}</td><td><strong>CEP</strong></td><td>${coop?.cep || '-'}</td></tr>
    <tr><td><strong>E-mail</strong></td><td>${coop?.email || '-'}</td><td><strong>Telefone</strong></td><td>${coop?.telefone || '-'}</td></tr>
    <tr><td><strong>Nº da Agência</strong></td><td>${coop?.banco_agencia || '-'}</td><td><strong>Nº da Conta</strong></td><td>${coop?.banco_conta || '-'}</td></tr>
    <tr><td><strong>Banco</strong></td><td colspan="3">${coop?.banco_nome || '-'}</td></tr>
    <tr><td><strong>Representante Legal</strong></td><td>${coop?.representante_legal || '-'}</td><td><strong>CPF</strong></td><td>${coop?.representante_cpf || '-'}</td></tr>
  </table>

  <h3>II — IDENTIFICAÇÃO DA ENTIDADE EXECUTORA DO PNAE/MEC</h3>
  <table>
    <tr><td><strong>Nome da Entidade</strong></td><td colspan="3">${prefeitura?.nome || edital?.titulo || '-'}</td></tr>
    <tr><td><strong>CNPJ</strong></td><td>${prefeitura?.cnpj || '-'}</td><td><strong>Município/UF</strong></td><td>${prefeitura?.municipio || '-'}/${prefeitura?.estado || '-'}</td></tr>
    <tr><td><strong>Endereço</strong></td><td colspan="3">${prefeitura?.endereco || '-'}</td></tr>
  </table>

  <h3>III — RELAÇÃO DE PRODUTOS</h3>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Produto</th>
        <th>Unidade</th>
        <th>Quantidade</th>
        <th>Preço Unitário</th>
        <th>Preço Total</th>
        <th>Cronograma de Entrega</th>
      </tr>
    </thead>
    <tbody>
      ${itensRows}
      <tr>
        <td colspan="5" style="text-align:right;font-weight:bold;">VALOR TOTAL</td>
        <td colspan="2" style="font-weight:bold;">R$ ${valorTotal.toFixed(2)}</td>
      </tr>
    </tbody>
  </table>

  <div class="declaration">
    <p>Declaro estar de acordo com as condições estabelecidas neste projeto e que as informações acima conferem com as condições de fornecimento.</p>
  </div>

  <div class="signature">
    <p>Local e Data: ______________________, ____/____/________</p>
    <br><br>
    <div class="signature-line">
      Assinatura do Representante Legal do Grupo Formal
    </div>
  </div>
</body>
</html>`;

    return new Response(JSON.stringify({ html }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
