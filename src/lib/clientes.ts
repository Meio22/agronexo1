export type OrigemCliente = 'cadastro' | 'catalogo' | 'whatsapp';

export interface ClienteCadastro {
  id: string;
  nome: string;
  telefone: string | null;
  documento?: string | null;
  email?: string | null;
  [key: string]: unknown;
}

export interface PedidoCliente {
  id: string;
  origem: 'catalogo' | 'whatsapp';
  cliente_nome: string | null;
  cliente_telefone: string | null;
  total: number | null;
  status: string | null;
  created_at: string | null;
}

export interface ClienteUnificado {
  key: string;
  nome: string;
  telefone: string | null;
  documento: string | null;
  cadastro: ClienteCadastro | null;
  origens: OrigemCliente[];
  pedidos: PedidoCliente[];
  totalPedidos: number;
  totalComprado: number;
  ultimaCompra: string | null;
}

/** Só dígitos, sem o código do país 55 quando o número tem 12+ dígitos. */
export function normalizarTelefone(tel: string | null | undefined): string {
  let d = (tel || '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return d;
}

/** DDD + 8 últimos dígitos: o WhatsApp às vezes devolve o celular sem o nono dígito. */
export function chaveTelefone(tel: string | null | undefined): string {
  const d = normalizarTelefone(tel);
  return d.length === 11 ? d.slice(0, 2) + d.slice(3) : d;
}

export function unificarClientes(cadastros: ClienteCadastro[], pedidos: PedidoCliente[]): ClienteUnificado[] {
  const map = new Map<string, ClienteUnificado>();

  for (const c of cadastros) {
    const tel = chaveTelefone(c.telefone);
    const key = tel ? `tel:${tel}` : `cad:${c.id}`;
    if (map.has(key)) {
      // telefone duplicado entre cadastros: mantém cada cadastro separado
      map.set(`cad:${c.id}`, novo(`cad:${c.id}`, c));
    } else {
      map.set(key, novo(key, c));
    }
  }

  for (const p of pedidos) {
    const tel = chaveTelefone(p.cliente_telefone);
    const key = tel ? `tel:${tel}` : `ped:${p.id}`;
    let cli = map.get(key);
    if (!cli) {
      cli = {
        key, nome: p.cliente_nome?.trim() || 'Sem nome', telefone: p.cliente_telefone, documento: null,
        cadastro: null, origens: [], pedidos: [], totalPedidos: 0, totalComprado: 0, ultimaCompra: null,
      };
      map.set(key, cli);
    }
    if (!cli.origens.includes(p.origem)) cli.origens.push(p.origem);
    cli.pedidos.push(p);
    cli.totalPedidos += 1;
    cli.totalComprado += Number(p.total) || 0;
    if (p.created_at && (!cli.ultimaCompra || p.created_at > cli.ultimaCompra)) cli.ultimaCompra = p.created_at;
  }

  for (const c of map.values()) {
    c.pedidos.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  }
  return [...map.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function novo(key: string, c: ClienteCadastro): ClienteUnificado {
  return {
    key, nome: c.nome, telefone: c.telefone, documento: (c.documento as string) || null, cadastro: c,
    origens: ['cadastro'], pedidos: [], totalPedidos: 0, totalComprado: 0, ultimaCompra: null,
  };
}
