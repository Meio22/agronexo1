import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertTriangle, Download, Save, RefreshCw, Trash2, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Document, Packer, Paragraph, TextRun, Table as DTable, TableRow as DRow, TableCell as DCell, WidthType, AlignmentType, BorderStyle, ShadingType } from 'docx';
import { distribuirProjetoVenda, LIMITE_DAP_PNAE, type Alocacao as A0, type ItemVenda } from '../../../supabase/functions/radar-pnae/match';

const db = supabase as any;
type Alocacao = A0 & { manual?: boolean };
const P = '[PREENCHER]';
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const v = (s?: string | null) => (s && String(s).trim()) || P;
const ORG_FIELDS: [string, string][] = [['name', 'Nome'], ['cnpj', 'CNPJ'], ['address', 'Endereço'], ['city', 'Município'], ['state', 'UF'], ['zip_code', 'CEP'], ['phone', 'Telefone'], ['email', 'E-mail'], ['legal_rep_name', 'Representante legal'], ['legal_rep_cpf', 'CPF do representante'], ['bank_name', 'Banco'], ['bank_branch', 'Agência'], ['bank_account', 'Conta-corrente']];

interface Estado { alocacoes: Alocacao[]; acompanhamento: string; caracteristicas: string; local: string; executora: { nome: string; cnpj: string; municipio: string; endereco: string; fone: string; representante: string; email: string } }

export function ProjetoVenda({ org, chamada: c, itens, catalogo = [] }: { org: string; chamada: any; itens: ItemVenda[]; catalogo?: { descricao: string; unidade: string; preco: number }[] }) {
  const [novo, setNovo] = useState<{ member_id: string; descricao: string; unidade: string; quantidade: string; preco: string } | null>(null);
  const [orgRow, setOrgRow] = useState<any>(null);
  const [membros, setMembros] = useState<Record<string, any>>({});
  const [st, setSt] = useState<Estado | null>(null);
  const [avisos, setAvisos] = useState<{ semDados: string[]; faltando: { descricao: string; quantidade: number }[] }>({ semDados: [], faltando: [] });
  const [loading, setLoading] = useState(false);

  const gerar = async (o = orgRow) => {
    setLoading(true);
    const [{ data: ms }, { data: prods }] = await Promise.all([
      db.from('members').select('id,name,cpf,caf_dap_number,branch,account_number,bank_name,status').eq('organization_id', org).eq('status', 'active'),
      db.from('member_production').select('member_id,product_type,quantity,status').eq('organization_id', org),
    ]);
    const mm: Record<string, any> = {}; (ms ?? []).forEach((m: any) => (mm[m.id] = m)); setMembros(mm);
    const agg: Record<string, any> = {};
    (prods ?? []).filter((p: any) => mm[p.member_id] && Number(p.quantity) > 0 && !/reje|cancel/i.test(p.status ?? '')).forEach((p: any) => {
      const k = `${p.member_id}|${p.product_type}`; const m = mm[p.member_id];
      agg[k] ??= { member_id: p.member_id, nome: m.name, cpf: m.cpf, dap: m.caf_dap_number, produto: p.product_type, volume: 0 };
      agg[k].volume += Number(p.quantity) || 0;
    });
    const r = distribuirProjetoVenda(itens, Object.values(agg));
    setAvisos({ semDados: r.semDados, faltando: r.faltando });
    const comprador = c.extracao?.classificacao ?? {}; // lido do edital pela IA
    const nMembros = new Set(r.alocacoes.map((a) => a.member_id)).size;
    setSt({
      alocacoes: [...(st?.alocacoes ?? []).filter((a) => a.manual), ...r.alocacoes],
      local: `${o?.city ?? P}/${o?.state ?? ''}`,
      executora: { nome: c.orgao ?? P, cnpj: c.cnpj_comprador ?? comprador.cnpj_comprador ?? P, municipio: `${c.municipio ?? P}/${c.uf ?? ''}`, endereco: comprador.endereco_comprador ?? P, fone: comprador.telefone_comprador ?? '', representante: comprador.representante_comprador ?? P, email: comprador.email_comprador ?? '' },
      acompanhamento: `As entregas serão organizadas pela ${o?.name ?? 'cooperativa'} conforme o cronograma da Entidade Executora. Os produtos serão recebidos dos agricultores, conferidos (quantidade, qualidade e padrão) e transportados até os pontos de entrega. Cada entrega terá termo de recebimento assinado pelo responsável da escola/unidade, com registro em sistema de controle por agricultor e por produto, permitindo acompanhar o saldo do contrato e corrigir eventuais falhas de entrega.`,
      caracteristicas: `A ${o?.name ?? 'cooperativa'}${o?.cnpj ? `, CNPJ ${o.cnpj},` : ''} é uma organização da agricultura familiar com sede em ${o?.city ?? P}/${o?.state ?? ''}. Conta com ${Object.keys(mm).length} associados ativos, dos quais ${nMembros} participam deste projeto. Missão: [PREENCHER]. Área de abrangência: [PREENCHER]. Histórico: [PREENCHER].`,
    });
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      const { data: o } = await db.from('organizations').select('*').eq('id', org).single(); setOrgRow(o);
      let salvo: Estado | null = null; try { const j = JSON.parse(c.minuta ?? ''); if (j?.tipo === 'anexo_vi') salvo = j.estado; } catch { /* texto antigo */ }
      if (salvo) {
        setSt(salvo);
        const { data: ms } = await db.from('members').select('id,name,cpf,caf_dap_number,branch,account_number,bank_name').eq('organization_id', org);
        const mm: Record<string, any> = {}; (ms ?? []).forEach((m: any) => (mm[m.id] = m)); setMembros(mm);
      } else await gerar(o);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  const porMembro = useMemo(() => {
    const g: Record<string, Alocacao[]> = {}; (st?.alocacoes ?? []).forEach((a) => (g[a.member_id] ??= []).push(a)); return g;
  }, [st]);
  const porProduto = useMemo(() => {
    const g: Record<string, { descricao: string; unidade: string; quantidade: number; preco: number; total: number }> = {};
    (st?.alocacoes ?? []).forEach((a) => { const k = a.descricao; g[k] ??= { descricao: a.descricao, unidade: a.unidade, quantidade: 0, preco: a.preco, total: 0 }; g[k].quantidade += a.quantidade; g[k].total += a.total; });
    return Object.values(g);
  }, [st]);
  const totalProjeto = (st?.alocacoes ?? []).reduce((s, a) => s + a.total, 0);
  const excedeDap = Object.entries((st?.alocacoes ?? []).reduce((g: Record<string, { nome: string; t: number }>, a) => { const k = a.dap || a.member_id; g[k] ??= { nome: a.nome, t: 0 }; g[k].t += a.total; return g; }, {})).filter(([, x]) => x.t > LIMITE_DAP_PNAE).map(([, x]) => `${x.nome} (${brl(x.t)})`);
  const semCadastro = [...new Set((st?.alocacoes ?? []).filter((a) => !a.cpf || !a.dap).map((a) => a.nome))];
  const faltaOrg = ORG_FIELDS.filter(([k]) => !orgRow?.[k]).map(([, l]) => l);

  if (!st) return <p className="text-sm text-muted-foreground">{loading ? 'Montando projeto…' : 'Carregando…'}</p>;

  const setAloc = (i: number, q: number) => setSt({ ...st, alocacoes: st.alocacoes.map((a, k) => (k === i ? { ...a, quantidade: q, total: Math.round(q * a.preco * 100) / 100 } : a)) });
  const delAloc = (i: number) => setSt({ ...st, alocacoes: st.alocacoes.filter((_, k) => k !== i) });
  const refDe = (d: string) => catalogo.find((x) => x.descricao === d && x.preco > 0) ?? null;
  const RefInfo = ({ d, preco }: { d: string; preco: number }) => { const r = refDe(d); if (!r) return <div className="text-xs text-muted-foreground">Sem preço de referência no edital</div>; const acima = preco > r.preco + 1e-9; return <div className={`text-xs ${acima ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>Referência do edital: {brl(r.preco)}{r.unidade ? ` / ${r.unidade}` : ''}{acima ? ' — acima da referência' : ''}</div>; };
  const addNovo = () => {
    if (!novo) return; const m = membros[novo.member_id]; const q = Number(novo.quantidade.replace(',', '.')); const pr = Number(novo.preco.replace(',', '.'));
    if (!m || !novo.descricao.trim() || !(q > 0)) { toast.error('Escolha o agricultor, o produto e a quantidade.'); return; }
    setSt({ ...st, alocacoes: [...st.alocacoes, { manual: true, member_id: m.id, nome: m.name, cpf: m.cpf ?? '', dap: m.caf_dap_number ?? '', descricao: novo.descricao.trim(), unidade: novo.unidade, quantidade: q, preco: pr || 0, total: Math.round(q * (pr || 0) * 100) / 100 }] });
    setNovo(null);
  };
  const setPreco = (i: number, pr: number) => setSt({ ...st, alocacoes: st.alocacoes.map((a, k) => (k === i ? { ...a, preco: pr, total: Math.round(a.quantidade * pr * 100) / 100 } : a)) });
  const salvar = async () => {
    const patch: any = {}; ORG_FIELDS.forEach(([k]) => (patch[k] = orgRow?.[k] || null)); delete patch.name;
    const { error: e1 } = await db.from('organizations').update(patch).eq('id', org);
    const { error: e2 } = await db.from('radar_chamadas').update({ minuta: JSON.stringify({ tipo: 'anexo_vi', estado: st }), revisao_status: 'minuta' }).eq('id', c.id);
    if (e1 || e2) toast.error((e1 ?? e2).message); else toast.success('Projeto de venda salvo.');
  };

  const titulo = `Identificação da proposta de atendimento à Chamada Pública nº ${v(c.numero)} do(a) ${v(c.orgao)}`;
  const membroInfo = (id: string) => membros[id] ?? {};
  const linhasD = Object.keys(porMembro).map((id) => { const m = membroInfo(id); const a = porMembro[id][0]; return [a.nome, a.cpf, a.dap, v(m.branch), v(m.account_number)]; });
  const data = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  const baixarPdf = () => {
    const doc = new jsPDF(); const o = orgRow ?? {}; const e = st.executora; let y = 12;
    const st0 = { fontSize: 8, cellPadding: 1.5 } as any; const head = { fillColor: [220, 220, 220], textColor: 20 } as any;
    const t = (body: any[], h?: any[]) => { autoTable(doc, { startY: y, head: h ? [h] : undefined, body, styles: st0, headStyles: head, theme: 'grid', margin: { left: 10, right: 10 } }); y = (doc as any).lastAutoTable.finalY + 4; };
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.text('PROJETO DE VENDA DE GÊNEROS ALIMENTÍCIOS DA AGRICULTURA FAMILIAR PARA ALIMENTAÇÃO ESCOLAR', 105, y, { align: 'center', maxWidth: 190 }); y += 9;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(titulo, 105, y, { align: 'center', maxWidth: 190 }); y += 6;
    t([[`1. Nome do Proponente: ${v(o.name)}`, `2. CNPJ: ${v(o.cnpj)}`], [`3. Endereço: ${v(o.address)}`, `4. Município: ${v(o.city)}/${o.state ?? ''}   5. CEP: ${v(o.zip_code)}`], [`6. Representante legal: ${v(o.legal_rep_name)}`, `7. CPF: ${v(o.legal_rep_cpf)}   8. DDD/Fone: ${v(o.phone)}`], [`9. Banco: ${v(o.bank_name)}`, `10. Agência: ${v(o.bank_branch)}   11. Conta: ${v(o.bank_account)}`]], ['I – IDENTIFICAÇÃO DOS FORNECEDORES — A. Grupo Formal', '']);
    t(linhasD, ['D – Fornecedores participantes: Nome', 'CPF', 'CAF/DAP', 'Agência', 'Conta-corrente']);
    t([[`Entidade Executora: ${e.nome}`, `CNPJ: ${e.cnpj}`, `Município/UF: ${e.municipio}`], [`Endereço: ${e.endereco}`, `DDD/Fone: ${e.fone}`, ''], [`Representante: ${e.representante}`, `E-mail: ${e.email}`, '']], ['II – IDENTIFICAÇÃO DA ENTIDADE EXECUTORA DO PNAE/FNDE/MEC', '', '']);
    const b3: any[] = [];
    Object.values(porMembro).forEach((l) => { l.forEach((a, i) => b3.push([i === 0 ? `${a.nome}\nCPF ${a.cpf}\nCAF/DAP ${a.dap}` : '', a.descricao, a.unidade, a.quantidade.toLocaleString('pt-BR'), brl(a.preco), brl(a.total)])); b3.push(['', '', '', '', 'Total agricultor', brl(l.reduce((s, a) => s + a.total, 0))]); });
    b3.push(['Total do projeto', '', '', '', '', brl(totalProjeto)]);
    t(b3, ['III – Agricultor familiar', 'Produto', 'Unidade', 'Quantidade', 'Preço/Unid.', 'Valor Total']);
    t([...porProduto.map((p) => [p.descricao, p.unidade, p.quantidade.toLocaleString('pt-BR'), brl(p.preco), brl(p.total)]), ['', '', '', 'Total do projeto', brl(totalProjeto)]], ['IV – TOTALIZAÇÃO POR PRODUTO', 'Unidade', 'Quantidade', 'Preço/Unid.', 'Valor Total']);
    t([[st.acompanhamento]], ['IV – MECANISMOS DE ACOMPANHAMENTO DAS ENTREGAS DOS PRODUTOS']);
    t([[st.caracteristicas]], ['V – CARACTERÍSTICAS DO FORNECEDOR PROPONENTE']);
    t([['Declaro estar de acordo com as condições estabelecidas neste projeto e que as informações acima conferem com as condições de fornecimento.'], [`Local e Data: ${st.local}, ${data}`], ['Assinatura do Representante do Grupo Formal: ______________________________'], [`Fone/E-mail: ${v(o.phone)} / ${v(o.email)}`], [`CPF: ${v(o.legal_rep_cpf)}`]]);
    doc.save(`projeto-de-venda-${(c.numero ?? 'pnae').replace(/\W+/g, '-')}.pdf`);
  };

  const baixarWord = async () => {
    const o = orgRow ?? {}; const e = st.executora; const W = 9638;
    const bd = { style: BorderStyle.SINGLE, size: 4, color: '000000' }; const borders = { top: bd, bottom: bd, left: bd, right: bd };
    const cell = (text: string, opts: { span?: number; w: number; bold?: boolean; shade?: boolean }) => new DCell({ borders, columnSpan: opts.span, width: { size: opts.w, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 }, shading: opts.shade ? { fill: 'D9D9D9', type: ShadingType.CLEAR } : undefined, children: text.split('\n').map((l) => new Paragraph({ children: [new TextRun({ text: l, bold: opts.bold, size: 18 })] })) });
    const tabela = (cols: number[], rows: { t: string; span?: number; bold?: boolean; shade?: boolean }[][]) => new DTable({ width: { size: W, type: WidthType.DXA }, columnWidths: cols, rows: rows.map((r) => { let i = 0; return new DRow({ children: r.map((x) => { const span = x.span ?? 1; const w = cols.slice(i, i + span).reduce((a, b) => a + b, 0); i += span; return cell(x.t, { span: x.span, w, bold: x.bold, shade: x.shade }); }) }); }) });
    const H = (t: string, span: number) => [{ t, span, bold: true, shade: true }];
    const c2 = [4819, 4819]; const c5 = [2838, 1700, 1700, 1700, 1700]; const c6 = [2638, 2000, 1000, 1300, 1300, 1400];
    const b3: any[] = [H('III – RELAÇÃO DE FORNECEDORES E PRODUTOS', 6), ['1. Identificação do agricultor familiar', '2. Produto', '3. Unidade', '4. Quantidade', '5. Preço/Unidade', '6. Valor Total'].map((t) => ({ t, bold: true }))];
    Object.values(porMembro).forEach((l) => { l.forEach((a, i) => b3.push([{ t: i === 0 ? `Nome: ${a.nome}\nCPF: ${a.cpf}\nNº DAP: ${a.dap}` : '' }, { t: a.descricao }, { t: a.unidade }, { t: a.quantidade.toLocaleString('pt-BR') }, { t: brl(a.preco) }, { t: brl(a.total) }])); b3.push([{ t: '', span: 4 }, { t: 'Total agricultor', bold: true }, { t: brl(l.reduce((s, a) => s + a.total, 0)), bold: true }]); });
    b3.push([{ t: 'Total do projeto', span: 5, bold: true }, { t: brl(totalProjeto), bold: true }]);
    const sp = () => new Paragraph({ children: [] });
    const doc = new Document({
      styles: { default: { document: { run: { font: 'Arial', size: 18 } } } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1134, right: 1134 } } }, children: [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'PROJETO DE VENDA DE GÊNEROS ALIMENTÍCIOS DA AGRICULTURA FAMILIAR PARA ALIMENTAÇÃO ESCOLAR', bold: true, size: 22 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: titulo, size: 18 })] }),
        tabela(c2, [H('I – IDENTIFICAÇÃO DOS FORNECEDORES', 2), [{ t: 'A – Grupo Formal', span: 2, bold: true }],
          [{ t: `1. Nome do Proponente: ${v(o.name)}` }, { t: `2. CNPJ: ${v(o.cnpj)}` }], [{ t: `3. Endereço: ${v(o.address)}` }, { t: `4. Município: ${v(o.city)}/${o.state ?? ''}    5. CEP: ${v(o.zip_code)}` }],
          [{ t: `6. Nome do representante legal: ${v(o.legal_rep_name)}` }, { t: `7. CPF: ${v(o.legal_rep_cpf)}    8. DDD/Fone: ${v(o.phone)}` }], [{ t: `9. Banco: ${v(o.bank_name)}` }, { t: `10. Nº da Agência: ${v(o.bank_branch)}    11. Nº da conta-corrente: ${v(o.bank_account)}` }],
          [{ t: 'B – Fornecedor Individual: não se aplica', span: 2 }], [{ t: 'C – Grupo Informal: não se aplica', span: 2 }]]),
        sp(),
        tabela(c5, [H('D – Fornecedores participantes (Grupo Formal e Informal)', 5), ['1. Nome', '2. CPF', '3. DAP', '4. Nº da Agência', '5. Nº da conta-corrente'].map((t) => ({ t, bold: true })), ...linhasD.map((r) => r.map((t) => ({ t })))]),
        sp(),
        tabela([3612, 3013, 3013], [H('II – IDENTIFICAÇÃO DA ENTIDADE EXECUTORA DO PNAE/FNDE/MEC', 3), [{ t: `Entidade Executora:\n${e.nome}` }, { t: `CNPJ:\n${e.cnpj}` }, { t: `Município/UF:\n${e.municipio}` }], [{ t: `Endereço:\n${e.endereco}`, span: 2 }, { t: `DDD/Fone: ${e.fone}` }], [{ t: `Nome do representante:\n${e.representante}`, span: 2 }, { t: `E-mail: ${e.email}` }]]),
        sp(),
        tabela(c6, b3),
        sp(),
        tabela([3238, 1300, 1600, 1700, 1800], [H('IV – TOTALIZAÇÃO POR PRODUTO', 5), ['1. Produto', '2. Unidade', '3. Quantidade', '4. Preço/Unidade', '5. Valor Total por Produto'].map((t) => ({ t, bold: true })), ...porProduto.map((p) => [{ t: p.descricao }, { t: p.unidade }, { t: p.quantidade.toLocaleString('pt-BR') }, { t: brl(p.preco) }, { t: brl(p.total) }]), [{ t: 'Total do projeto:', span: 4, bold: true }, { t: brl(totalProjeto), bold: true }]]),
        sp(),
        tabela([W], [H('IV – DESCREVER OS MECANISMOS DE ACOMPANHAMENTO DAS ENTREGAS DOS PRODUTOS', 1), [{ t: st.acompanhamento }]]), sp(),
        tabela([W], [H('V – CARACTERÍSTICAS DO FORNECEDOR PROPONENTE (breve histórico, número de sócios, missão, área de abrangência)', 1), [{ t: st.caracteristicas }]]), sp(),
        new Paragraph({ spacing: { after: 200 }, children: [new TextRun('Declaro estar de acordo com as condições estabelecidas neste projeto e que as informações acima conferem com as condições de fornecimento.')] }),
        tabela(c2, [[{ t: `Local e Data:\n${st.local}, ${data}` }, { t: 'Assinatura do Representante do Grupo Formal:\n\n\n' }], [{ t: `Fone/E-mail:\n${v(o.phone)} / ${v(o.email)}` }, { t: `CPF:\n${v(o.legal_rep_cpf)}` }]]),
      ] }],
    });
    const blob = await Packer.toBlob(doc); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `projeto-de-venda-${(c.numero ?? 'pnae').replace(/\W+/g, '-')}.docx`; a.click(); URL.revokeObjectURL(a.href);
  };

  const ex = st.executora; const setEx = (k: keyof Estado['executora'], val: string) => setSt({ ...st, executora: { ...ex, [k]: val } });
  return (
    <div className="space-y-4 text-sm">
      <p className="text-xs text-muted-foreground">Modelo Anexo VI. Produtores vêm do cadastro de membros e da produção cadastrada; nunca passa do volume de cada membro nem do limite de R$ 40.000 por CAF/DAP.</p>
      {(faltaOrg.length > 0 || excedeDap.length > 0 || semCadastro.length > 0 || avisos.semDados.length > 0 || avisos.faltando.length > 0) && (
        <div className="rounded-md border border-destructive/40 p-3 space-y-1">
          {faltaOrg.length > 0 && <div className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />Faltam dados da cooperativa: {faltaOrg.join(', ')}.</div>}
          {excedeDap.length > 0 && <div className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />Acima de R$ 40.000 por CAF/DAP: {excedeDap.join(', ')}.</div>}
          {semCadastro.length > 0 && <div className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />Sem CPF ou CAF/DAP no cadastro: {semCadastro.join(', ')}.</div>}
          {avisos.semDados.length > 0 && <div className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />Membros sem CPF ou CAF/DAP (ficaram de fora): {avisos.semDados.join(', ')}.</div>}
          {avisos.faltando.map((f, i) => <div key={i} className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-muted-foreground" />Sem produtor suficiente para {f.descricao}: faltam {f.quantidade.toLocaleString('pt-BR')}.</div>)}
        </div>
      )}
      <div>
        <h4 className="font-semibold mb-2">I – Dados da cooperativa (Grupo Formal)</h4>
        <div className="grid md:grid-cols-3 gap-2">{ORG_FIELDS.map(([k, l]) => <div key={k}><Label className="text-xs">{l}</Label><Input value={orgRow?.[k] ?? ''} disabled={k === 'name'} onChange={(e) => setOrgRow({ ...orgRow, [k]: e.target.value })} /></div>)}</div>
      </div>
      <div>
        <h4 className="font-semibold mb-2">II – Entidade executora</h4>
        <div className="grid md:grid-cols-3 gap-2">{([['nome', 'Entidade'], ['cnpj', 'CNPJ'], ['municipio', 'Município/UF'], ['endereco', 'Endereço'], ['fone', 'Telefone'], ['representante', 'Representante'], ['email', 'E-mail']] as const).map(([k, l]) => <div key={k}><Label className="text-xs">{l}</Label><Input value={ex[k]} onChange={(e) => setEx(k, e.target.value)} /></div>)}</div>
      </div>
      <div>
        <div className="flex items-center justify-between mb-2"><h4 className="font-semibold">III – Fornecedores e produtos</h4><div className="flex gap-2"><Button size="sm" onClick={() => setNovo({ member_id: '', descricao: '', unidade: '', quantidade: '', preco: '' })}><Plus className="h-4 w-4 mr-1" />Adicionar produtor</Button><Button size="sm" variant="outline" onClick={() => gerar()} disabled={loading}><RefreshCw className="h-4 w-4 mr-1" />Redistribuir pelos cadastros</Button></div></div>
        {novo && (
          <div className="grid md:grid-cols-6 gap-2 items-end rounded-md border p-3 mb-2">
            <div className="md:col-span-2"><Label className="text-xs">Agricultor</Label>
              <Select value={novo.member_id} onValueChange={(x) => setNovo({ ...novo, member_id: x })}><SelectTrigger><SelectValue placeholder="Escolha o membro" /></SelectTrigger>
                <SelectContent>{Object.values(membros).sort((a: any, b: any) => a.name.localeCompare(b.name)).map((m: any) => <SelectItem key={m.id} value={m.id}>{m.name}{!m.cpf || !m.caf_dap_number ? ' (sem CPF/CAF)' : ''}</SelectItem>)}</SelectContent></Select></div>
            <div className="md:col-span-2"><Label className="text-xs">Produto</Label>
              <Input list="pv-produtos" value={novo.descricao} placeholder="Item da chamada ou digite" onChange={(e) => { const it = catalogo.find((x) => x.descricao === e.target.value); setNovo({ ...novo, descricao: e.target.value, ...(it ? { unidade: it.unidade, preco: it.preco ? String(it.preco) : novo.preco } : {}) }); }} />
              <datalist id="pv-produtos">{catalogo.map((x, i) => <option key={i} value={x.descricao} />)}</datalist></div>
            <div><Label className="text-xs">Unidade</Label><Input value={novo.unidade} onChange={(e) => setNovo({ ...novo, unidade: e.target.value })} /></div>
            <div><Label className="text-xs">Quantidade</Label><Input value={novo.quantidade} onChange={(e) => setNovo({ ...novo, quantidade: e.target.value })} /></div>
            <div><Label className="text-xs">Preço unitário (R$)</Label><Input value={novo.preco} onChange={(e) => setNovo({ ...novo, preco: e.target.value })} className={refDe(novo.descricao) && Number(novo.preco.replace(',', '.')) > refDe(novo.descricao)!.preco ? 'text-destructive' : ''} /><RefInfo d={novo.descricao} preco={Number(novo.preco.replace(',', '.')) || 0} /></div>
            <div className="md:col-span-5 flex gap-2"><Button size="sm" onClick={addNovo}>Incluir</Button><Button size="sm" variant="ghost" onClick={() => setNovo(null)}>Cancelar</Button></div>
          </div>
        )}
        <Table>
          <TableHeader><TableRow><TableHead>Agricultor</TableHead><TableHead>CPF / CAF</TableHead><TableHead>Produto</TableHead><TableHead>Quantidade</TableHead><TableHead>Preço</TableHead><TableHead>Total</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {st.alocacoes.map((a, i) => (
              <TableRow key={i}><TableCell>{a.nome}{a.manual && <span className="ml-1 text-xs text-muted-foreground">(manual)</span>}</TableCell><TableCell className="text-xs">{a.cpf}<br />{a.dap}</TableCell><TableCell>{a.descricao} <span className="text-muted-foreground">({a.unidade})</span></TableCell>
                <TableCell><Input type="number" className="w-24 h-8" value={a.quantidade} onChange={(e) => setAloc(i, Number(e.target.value))} /></TableCell><TableCell><Input type="number" step="0.01" className={`w-24 h-8 ${refDe(a.descricao) && a.preco > refDe(a.descricao)!.preco ? 'text-destructive' : ''}`} value={a.preco} onChange={(e) => setPreco(i, Number(e.target.value))} /><RefInfo d={a.descricao} preco={a.preco} /></TableCell><TableCell>{brl(a.total)}</TableCell>
                <TableCell><Button size="icon" variant="ghost" onClick={() => delAloc(i)}><Trash2 className="h-4 w-4" /></Button></TableCell></TableRow>
            ))}
            {!st.alocacoes.length && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Nenhum membro com produção cadastrada para os itens desta chamada. Use "Adicionar produtor".</TableCell></TableRow>}
            <TableRow className="font-semibold"><TableCell colSpan={5} className="text-right">Total do projeto</TableCell><TableCell>{brl(totalProjeto)}</TableCell><TableCell /></TableRow>
          </TableBody>
        </Table>
      </div>
      <div><Label>Mecanismos de acompanhamento das entregas</Label><Textarea rows={4} value={st.acompanhamento} onChange={(e) => setSt({ ...st, acompanhamento: e.target.value })} /></div>
      <div><Label>Características do fornecedor proponente</Label><Textarea rows={4} value={st.caracteristicas} onChange={(e) => setSt({ ...st, caracteristicas: e.target.value })} /></div>
      <div className="w-64"><Label>Local</Label><Input value={st.local} onChange={(e) => setSt({ ...st, local: e.target.value })} /></div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={salvar}><Save className="h-4 w-4 mr-1" />Salvar</Button>
        <Button size="sm" variant="outline" onClick={baixarWord}><Download className="h-4 w-4 mr-1" />Baixar Word</Button>
        <Button size="sm" variant="outline" onClick={baixarPdf}><Download className="h-4 w-4 mr-1" />Baixar PDF</Button>
      </div>
    </div>
  );
}
