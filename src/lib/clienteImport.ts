// Cadastro de clientes: campos, repetidos, conferência da planilha e exportação.
import { normalizeProductName as norm } from '@/utils/productKey';
import type { Tables } from '@/integrations/supabase/types';
import { chaveTelefone, type PedidoCliente } from './clientes';
import { formatarDocumento, normalizarDocumento, tipoDocumento } from './documento';
import type { Cell, ReviewRow, SheetColumn, SheetData } from './spreadsheet';

export type Cliente = Tables<'nfe_destinatarios'>;

export const TIPOS_CLIENTE = ['Prefeitura', 'Órgão público', 'Conab', 'Escola ou universidade', 'Supermercado', 'Restaurante', 'Atacado e distribuidor', 'Pessoa física', 'Outro'];

export const CLIENTE_COLUMNS = [
  { key: 'nome', label: 'Nome', aliases: ['Nome ou razão social', 'Razão social', 'Cliente'] },
  { key: 'documento', label: 'CPF ou CNPJ', aliases: ['CPF/CNPJ', 'CNPJ/CPF', 'CNPJ', 'CPF', 'Documento'] },
  { key: 'tipo', label: 'Tipo' },
  { key: 'responsavel', label: 'Responsável' },
  { key: 'telefone', label: 'WhatsApp', aliases: ['Telefone', 'Celular', 'Telefone ou WhatsApp'] },
  { key: 'email', label: 'E-mail', aliases: ['Email'] },
  { key: 'banco', label: 'Banco' },
  { key: 'agencia', label: 'Agência' },
  { key: 'conta', label: 'Conta' },
  { key: 'cep', label: 'CEP' },
  { key: 'logradouro', label: 'Endereço', aliases: ['Logradouro', 'Rua'] },
  { key: 'numero', label: 'Número' },
  { key: 'complemento', label: 'Complemento' },
  { key: 'bairro', label: 'Bairro' },
  { key: 'municipio', label: 'Município', aliases: ['Cidade'] },
  { key: 'uf', label: 'UF', aliases: ['Estado'] },
  { key: 'ie', label: 'Inscrição estadual', aliases: ['IE'] },
  { key: 'observacoes', label: 'Observações' },
] as const satisfies readonly SheetColumn[];

export type CampoCliente = (typeof CLIENTE_COLUMNS)[number]['key'];
export type FormCliente = Record<CampoCliente, string>;
export type DadosCliente = Partial<Cliente> & { nome?: string };

export const formVazio = (): FormCliente => Object.fromEntries(CLIENTE_COLUMNS.map((c) => [c.key, ''])) as FormCliente;
export const formDoCliente = (c: Cliente): FormCliente =>
  Object.fromEntries(CLIENTE_COLUMNS.map(({ key }) => [key, key === 'documento' ? formatarDocumento(c.documento) : c[key] ?? ''])) as FormCliente;

const emailValido = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

/** Primeiro problema que impede gravar, ou null. */
export function erroDoForm(f: FormCliente): string | null {
  if (f.nome.trim().length < 2) return 'Informe o nome ou a razão social.';
  if (normalizarDocumento(f.documento) && !tipoDocumento(f.documento)) return 'CPF ou CNPJ inválido. Confira os números.';
  if (f.email.trim() && !emailValido(f.email.trim())) return 'E-mail inválido.';
  return null;
}

export function dadosParaGravar(f: FormCliente, atual?: Cliente | null): DadosCliente & { nome: string; documento_tipo: string } {
  const d = Object.fromEntries(CLIENTE_COLUMNS.map(({ key }) => [key, f[key].trim() || null])) as DadosCliente;
  d.documento = normalizarDocumento(f.documento) || null;
  d.uf = d.uf?.toUpperCase() ?? null;
  // O código do IBGE é do município antigo; a NF-e precisa buscar o novo
  if (atual?.codigo_municipio && (norm(atual.municipio) !== norm(d.municipio) || norm(atual.uf) !== norm(d.uf))) d.codigo_municipio = null;
  return { ...d, nome: f.nome.trim().replace(/\s+/g, ' '), documento_tipo: tipoDocumento(d.documento) ?? atual?.documento_tipo ?? 'cpf' };
}

export interface Repetidos { bloqueio: string | null; avisos: string[] }

/** Procura o mesmo cliente nos cadastros (também usados pela NF-e) e nos pedidos do catálogo e do WhatsApp. */
export function procurarRepetidos(f: Pick<FormCliente, 'nome' | 'documento' | 'telefone'>, id: string | null, clientes: Cliente[], pedidos: PedidoCliente[]): Repetidos {
  const outros = clientes.filter((c) => c.id !== id);
  const doc = normalizarDocumento(f.documento), tel = chaveTelefone(f.telefone), nome = norm(f.nome);
  const mesmoDoc = doc && outros.find((c) => normalizarDocumento(c.documento) === doc);
  if (mesmoDoc) return { bloqueio: `Este CPF ou CNPJ já é de ${mesmoDoc.nome}.`, avisos: [] };
  const avisos: string[] = [];
  const mesmoNome = nome && outros.find((c) => norm(c.nome) === nome);
  if (mesmoNome) avisos.push(`Já existe um cliente chamado ${mesmoNome.nome}${mesmoNome.documento ? ` (${formatarDocumento(mesmoNome.documento)})` : ', sem CPF ou CNPJ'}.`);
  const mesmoTel = tel && outros.find((c) => c.id !== (mesmoNome || null)?.id && chaveTelefone(c.telefone) === tel);
  if (mesmoTel) avisos.push(`Este telefone já é de ${mesmoTel.nome}.`);
  if (!id && nome) {
    const pedido = pedidos.find((p) => norm(p.cliente_nome) === nome && chaveTelefone(p.cliente_telefone) !== tel);
    if (pedido) avisos.push(`${pedido.cliente_nome} já comprou pelo ${pedido.origem === 'catalogo' ? 'catálogo' : 'WhatsApp'} com o telefone ${pedido.cliente_telefone || 'não informado'}. Para juntar os pedidos a este cadastro, use o mesmo telefone.`);
  }
  return { bloqueio: null, avisos };
}

export interface ClienteImport { id: string | null; dados: DadosCliente }

/** O Excel guarda CPF e CNPJ como número e perde os zeros do começo. Null: serve para os dois. */
const documentoDaCelula = (v: Cell | undefined): string | null => {
  if (typeof v !== 'number') return normalizarDocumento(v);
  const s = String(v);
  const cpf = s.padStart(11, '0'), cnpj = s.padStart(14, '0');
  const ehCpf = s.length <= 11 && !!tipoDocumento(cpf), ehCnpj = !!tipoDocumento(cnpj);
  return ehCpf && ehCnpj ? null : ehCpf ? cpf : ehCnpj ? cnpj : s;
};

export function conferirClientes(sheet: SheetData, clientes: Cliente[], pedidos: PedidoCliente[]): ReviewRow<ClienteImport>[] {
  if (!sheet.found.has('nome')) throw new Error('A planilha não tem a coluna Nome.');
  const vistos = new Map<string, number>();

  return sheet.rows.map(({ line, cells }) => {
    const texto = (k: CampoCliente) => (cells[k] == null ? '' : String(cells[k]).trim());
    const nome = texto('nome').replace(/\s+/g, ' ');
    const row: ReviewRow<ClienteImport> = { line, title: nome || `Linha ${line}`, kind: 'error', changes: [], notes: [], data: null };
    const falha = (msg: string) => ({ ...row, changes: [], notes: [msg] });

    const doc = documentoDaCelula(cells.documento);
    if (doc === null) return falha(`${texto('documento')} pode ser um CPF ou um CNPJ sem os zeros do começo. Digite o número completo, com a pontuação.`);
    if (doc && !tipoDocumento(doc)) return falha(`CPF ou CNPJ inválido: ${texto('documento')}.`);
    const email = texto('email');
    if (email && !emailValido(email)) return falha(`E-mail inválido: ${email}.`);
    if (!doc && nome.length < 2) return falha('Falta o nome.');

    let atual = doc ? clientes.find((c) => normalizarDocumento(c.documento) === doc) ?? null : null;
    if (!atual) {
      if (nome.length < 2) return falha('Falta o nome.');
      const mesmos = clientes.filter((c) => norm(c.nome) === norm(nome));
      // Com documento, o nome só identifica quem ainda não tem documento
      const possiveis = doc ? mesmos.filter((c) => !normalizarDocumento(c.documento)) : mesmos;
      if (possiveis.length > 1) return falha('Há mais de um cliente com este nome. Informe o CPF ou CNPJ.');
      atual = possiveis[0] ?? null;
      if (!atual && mesmos.length) row.notes.push('Já existe outro cliente com este nome e documento diferente.');
    }

    const ids = [atual && `id:${atual.id}`, doc && `doc:${doc}`, !atual && !doc && `nome:${norm(nome)}`].filter(Boolean) as string[];
    const repetida = ids.map((k) => vistos.get(k)).find((l) => l !== undefined);
    if (repetida !== undefined) return falha(`Repete o cliente da linha ${repetida}.`);
    ids.forEach((k) => vistos.set(k, line));

    const dados: DadosCliente = {};
    for (const { key, label } of CLIENTE_COLUMNS) {
      let valor = key === 'nome' ? nome : key === 'documento' ? doc : texto(key);
      if (!valor) continue; // célula vazia nunca apaga
      if (key === 'uf') valor = valor.toUpperCase();
      if (key === 'tipo') {
        const tipo = TIPOS_CLIENTE.find((t) => norm(t) === norm(valor));
        if (!tipo) { row.notes.push(`Tipo "${valor}" não está na lista; não será gravado.`); continue; }
        valor = tipo;
      }
      const antes = atual?.[key] ?? '';
      const igual = key === 'documento' ? normalizarDocumento(antes) === doc
        : key === 'telefone' || key === 'cep' ? !!antes && antes.replace(/\D/g, '') === valor.replace(/\D/g, '')
        : antes.trim() === valor;
      if (igual) continue;
      dados[key] = valor;
      const mostra = (v: string) => (key === 'documento' ? formatarDocumento(v) : v);
      row.changes.push({ label, from: mostra(antes), to: mostra(valor) });
    }
    if (dados.documento) dados.documento_tipo = tipoDocumento(doc)!;
    if (atual?.codigo_municipio && ((dados.municipio && norm(dados.municipio) !== norm(atual.municipio)) || (dados.uf && norm(dados.uf) !== norm(atual.uf)))) dados.codigo_municipio = null;
    if (atual && dados.nome && norm(dados.nome) !== norm(atual.nome)) row.notes.push('O nome vai mudar. Confira se é o mesmo cliente.');
    if (dados.telefone) {
      const { avisos } = procurarRepetidos({ nome: '', documento: '', telefone: dados.telefone }, atual?.id ?? null, clientes, []);
      row.notes.push(...avisos);
      if (!atual && !avisos.length && pedidos.some((p) => chaveTelefone(p.cliente_telefone) === chaveTelefone(dados.telefone))) row.notes.push('Já comprou pelo catálogo ou WhatsApp; os pedidos aparecem junto deste cadastro.');
    }

    row.title = atual?.nome ?? nome;
    row.kind = !atual ? 'new' : row.changes.length ? 'update' : 'same';
    row.data = { id: atual?.id ?? null, dados };
    return row;
  });
}

/** Cabeçalho e linhas nos mesmos títulos do modelo: dá para editar e importar de volta. */
export const linhasParaExportar = (clientes: Cliente[]): Cell[][] => [
  CLIENTE_COLUMNS.map((c) => c.label),
  ...clientes.map((c) => { const f = formDoCliente(c); return CLIENTE_COLUMNS.map(({ key }) => f[key] || null); }),
];
