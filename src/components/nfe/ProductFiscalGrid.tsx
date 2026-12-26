import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useNFeConfig } from '@/hooks/useNFeConfig';
import { supabase } from '@/integrations/supabase/client';
import { suggestNcm, FALLBACK_NCM } from '@/utils/ncmSuggestions';
import { Loader2, Save, Search, Wand2, AlertTriangle } from 'lucide-react';

interface ProductRow {
  id: string;
  name: string;
  unit: string | null;
  codigo: string | null;
  ncm: string | null;
  cest: string | null;
  cfop_padrao: string | null;
  origem: string | null;
  cst_padrao: string | null;
  csosn_padrao: string | null;
  cst_ibscbs: string | null;
  cclasstrib: string | null;
}

const FIELDS: (keyof ProductRow)[] = ['codigo', 'ncm', 'cest', 'cfop_padrao', 'origem', 'cst_padrao', 'csosn_padrao', 'cst_ibscbs', 'cclasstrib'];

export const ProductFiscalGrid: React.FC = () => {
  const organizationId = useOrganizationId();
  const { config } = useNFeConfig() as any;
  const { toast } = useToast();
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [dirty, setDirty] = useState<Record<string, Partial<ProductRow>>>({});
  const [invalidRows, setInvalidRows] = useState<Record<string, string[]>>({});


  const load = async () => {
    if (!organizationId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('products')
      .select('id, name, unit, codigo, ncm, cest, cfop_padrao, origem, cst_padrao, csosn_padrao, cst_ibscbs, cclasstrib')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name');
    if (error) {
      toast({ title: 'Erro ao carregar produtos', description: error.message, variant: 'destructive' });
    }
    setRows((data as any) || []);
    setDirty({});
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  const setField = (id: string, field: keyof ProductRow, value: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
    setDirty((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [field]: value } }));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !r.name.toLowerCase().includes(q) && !(r.codigo || '').toLowerCase().includes(q)) return false;
      if (onlyMissing && r.ncm && r.codigo) return false;
      return true;
    });
  }, [rows, search, onlyMissing]);

  const missingCount = rows.filter((r) => !r.ncm || !r.codigo).length;

  const generateCodes = () => {
    let seq = 0;
    const used = new Set(rows.map((r) => (r.codigo || '').trim()).filter(Boolean));
    const updates: Record<string, Partial<ProductRow>> = { ...dirty };
    const next = rows.map((r) => {
      if (r.codigo && r.codigo.trim()) return r;
      let code = '';
      do {
        seq += 1;
        code = `PROD-${String(seq).padStart(4, '0')}`;
      } while (used.has(code));
      used.add(code);
      updates[r.id] = { ...(updates[r.id] || {}), codigo: code };
      return { ...r, codigo: code };
    });
    setRows(next);
    setDirty(updates);
  };

  const suggestAllNcm = () => {
    const updates: Record<string, Partial<ProductRow>> = { ...dirty };
    const next = rows.map((r) => {
      if (r.ncm && r.ncm.trim()) return r;
      const s = suggestNcm(r.name);
      const ncm = s?.ncm || FALLBACK_NCM;
      updates[r.id] = { ...(updates[r.id] || {}), ncm };
      return { ...r, ncm };
    });
    setRows(next);
    setDirty(updates);
  };

  const applyDefaults = () => {
    const cfop = (config as any)?.cfop_padrao || '5102';
    const cst = (config as any)?.cst_padrao || '';
    const csosn = (config as any)?.csosn_padrao || '102';
    const cstIbs = (config as any)?.cst_ibscbs_padrao || '000';
    const cClass = (config as any)?.cclasstrib_padrao || '000001';
    const updates: Record<string, Partial<ProductRow>> = { ...dirty };
    const next = rows.map((r) => {
      const patch: Partial<ProductRow> = {};
      if (!r.cfop_padrao) patch.cfop_padrao = cfop;
      if (!r.origem) patch.origem = '0';
      if (!r.cst_padrao && cst) patch.cst_padrao = cst;
      if (!r.csosn_padrao) patch.csosn_padrao = csosn;
      if (!r.cst_ibscbs) patch.cst_ibscbs = cstIbs;
      if (!r.cclasstrib) patch.cclasstrib = cClass;
      if (Object.keys(patch).length === 0) return r;
      updates[r.id] = { ...(updates[r.id] || {}), ...patch };
      return { ...r, ...patch };
    });
    setRows(next);
    setDirty(updates);
  };

  const applyCfopCsosnToAll = () => {
    const cfop = ((config as any)?.cfop_padrao || '5101').trim();
    const csosn = ((config as any)?.csosn_padrao || '400').trim();
    const cst = ((config as any)?.cst_padrao || '').trim();
    const simples = ['1', '4'].includes(String((config as any)?.crt ?? '1'));
    const divergentes = rows.filter(
      (r) => (r.cfop_padrao && r.cfop_padrao !== cfop) || (simples && r.csosn_padrao && r.csosn_padrao !== csosn),
    ).length;
    if (
      divergentes > 0 &&
      !window.confirm(
        `${divergentes} produto(s) têm CFOP/CSOSN diferentes do padrão (${cfop}/${simples ? csosn : cst}). Deseja sobrescrever todos?`,
      )
    ) {
      return;
    }
    const updates: Record<string, Partial<ProductRow>> = { ...dirty };
    const next = rows.map((r) => {
      const patch: Partial<ProductRow> = { cfop_padrao: cfop };
      if (simples) patch.csosn_padrao = csosn;
      else if (cst) patch.cst_padrao = cst;
      if (!r.origem) patch.origem = '0';
      updates[r.id] = { ...(updates[r.id] || {}), ...patch };
      return { ...r, ...patch };
    });
    setRows(next);
    setDirty(updates);
    toast({
      title: `CFOP ${cfop} e ${simples ? `CSOSN ${csosn}` : `CST ${cst}`} aplicados a ${rows.length} produto(s)`,
      description: 'Clique em Salvar para gravar as alterações.',
    });
  };

  const generateIbsCbs = () => {

    const cstIbs = (config as any)?.cst_ibscbs_padrao || '000';
    const cClass = (config as any)?.cclasstrib_padrao || '000001';
    const updates: Record<string, Partial<ProductRow>> = { ...dirty };
    let count = 0;
    const next = rows.map((r) => {
      const patch: Partial<ProductRow> = {};
      if (!r.cst_ibscbs) patch.cst_ibscbs = cstIbs;
      if (!r.cclasstrib) patch.cclasstrib = cClass;
      if (Object.keys(patch).length === 0) return r;
      count++;
      updates[r.id] = { ...(updates[r.id] || {}), ...patch };
      return { ...r, ...patch };
    });
    setRows(next);
    setDirty(updates);
    const ibsE = (config as any)?.aliquota_ibs_estadual ?? 0.1;
    const ibsM = (config as any)?.aliquota_ibs_municipal ?? 0;
    const cbs = (config as any)?.aliquota_cbs ?? 0.9;
    toast({
      title: count > 0 ? `IBS/CBS preenchido em ${count} produto(s)` : 'Nenhum produto pendente de IBS/CBS',
      description: `CST ${cstIbs} · cClassTrib ${cClass} · alíquotas IBS ${ibsE}%/${ibsM}% e CBS ${cbs}% (aplicadas na emissão a partir da aba Configuração). Clique em Salvar para gravar.`,
    });
  };

  const validateBeforeSave = (ids: string[]) => {
    const problems: string[] = [];
    const invalid: Record<string, string[]> = {};

    const ibsE = (config as any)?.aliquota_ibs_estadual;
    const ibsM = (config as any)?.aliquota_ibs_municipal;
    const cbs = (config as any)?.aliquota_cbs;
    const missingRates: string[] = [];
    if (ibsE === null || ibsE === undefined || ibsE === '') missingRates.push('Alíquota IBS Estadual');
    if (ibsM === null || ibsM === undefined || ibsM === '') missingRates.push('Alíquota IBS Municipal');
    if (cbs === null || cbs === undefined || cbs === '') missingRates.push('Alíquota CBS');
    if (missingRates.length > 0) {
      problems.push(`Aba Configuração: ${missingRates.join(', ')} em branco`);
    }

    for (const id of ids) {
      const row = rows.find((r) => r.id === id);
      if (!row) continue;
      const missing: string[] = [];
      const cst = (row.cst_ibscbs || '').trim();
      const cClass = (row.cclasstrib || '').trim();
      if (!cst) missing.push('CST IBS/CBS');
      else if (cst.length !== 3) missing.push('CST IBS/CBS (3 dígitos)');
      if (!cClass) missing.push('cClassTrib');
      else if (cClass.length !== 6) missing.push('cClassTrib (6 dígitos)');
      if (missing.length > 0) {
        invalid[id] = missing;
        problems.push(`${row.name}: ${missing.join(', ')}`);
      }
    }

    setInvalidRows(invalid);
    return problems;
  };

  const save = async () => {
    const ids = Object.keys(dirty);
    if (ids.length === 0) return;

    const problems = validateBeforeSave(ids);
    if (problems.length > 0) {
      toast({
        title: 'Não foi possível salvar: dados fiscais incompletos',
        description: `${problems.slice(0, 5).join(' | ')}${problems.length > 5 ? ` | +${problems.length - 5} pendência(s)` : ''}`,
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);

    try {
      for (const id of ids) {
        const patch: any = {};
        FIELDS.forEach((f) => {
          if (dirty[id][f] !== undefined) {
            const v = (dirty[id][f] as string) ?? '';
            patch[f] = v.trim() === '' ? null : v.trim();
          }
        });
        const { error } = await supabase
          .from('products')
          .update(patch)
          .eq('id', id)
          .eq('organization_id', organizationId as string);
        if (error) throw error;
      }
      toast({ title: 'Dados fiscais salvos', description: `${ids.length} produto(s) atualizado(s).` });
      setDirty({});
      setInvalidRows({});

    } catch (e: any) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dados fiscais dos produtos</CardTitle>
        <CardDescription>
          Preencha Código e NCM aqui para que a emissão de NF-e complete os itens automaticamente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar produto..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="button" variant={onlyMissing ? 'default' : 'outline'} onClick={() => setOnlyMissing((v) => !v)} className="gap-2">
            <AlertTriangle className="h-4 w-4" />
            Sem código/NCM
            <Badge variant="secondary">{missingCount}</Badge>
          </Button>
          <Button type="button" variant="outline" onClick={generateCodes} className="gap-2">
            <Wand2 className="h-4 w-4" /> Gerar códigos faltantes
          </Button>
          <Button type="button" variant="outline" onClick={suggestAllNcm} className="gap-2">
            <Wand2 className="h-4 w-4" /> Sugerir NCM
          </Button>
          <Button type="button" variant="outline" onClick={applyDefaults} className="gap-2">
            <Wand2 className="h-4 w-4" /> Aplicar padrões
          </Button>
          <Button type="button" variant="outline" onClick={applyCfopCsosnToAll} className="gap-2">
            <Wand2 className="h-4 w-4" /> Aplicar CFOP/CSOSN padrão a todos
          </Button>
          <Button type="button" variant="outline" onClick={generateIbsCbs} className="gap-2">
            <Wand2 className="h-4 w-4" /> Gerar IBS/CBS
          </Button>


          <Button type="button" onClick={save} disabled={saving || Object.keys(dirty).length === 0} className="gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar {Object.keys(dirty).length > 0 ? `(${Object.keys(dirty).length})` : ''}
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-8 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando produtos...
          </div>
        ) : (
          <div className="overflow-x-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[180px]">Produto</TableHead>
                  <TableHead className="min-w-[120px]">Código</TableHead>
                  <TableHead className="min-w-[110px]">NCM</TableHead>
                  <TableHead className="min-w-[100px]">CEST</TableHead>
                  <TableHead className="min-w-[90px]">CFOP</TableHead>
                  <TableHead className="min-w-[80px]">Origem</TableHead>
                  <TableHead className="min-w-[90px]">CST</TableHead>
                  <TableHead className="min-w-[90px]">CSOSN</TableHead>
                  <TableHead className="min-w-[110px]">CST IBS/CBS</TableHead>
                  <TableHead className="min-w-[110px]">cClassTrib</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center text-muted-foreground py-6">
                      Nenhum produto encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => {
                    const sugg = suggestNcm(r.name);
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          {r.name}
                          {!r.ncm && sugg && (
                            <button
                              type="button"
                              className="ml-2 text-xs text-primary underline"
                              onClick={() => setField(r.id, 'ncm', sugg.ncm)}
                            >
                              usar {sugg.ncm}
                            </button>
                          )}
                        </TableCell>
                        <TableCell>
                          <Input value={r.codigo || ''} onChange={(e) => setField(r.id, 'codigo', e.target.value)} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.ncm || ''} maxLength={8} onChange={(e) => setField(r.id, 'ncm', e.target.value.replace(/\D/g, ''))} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.cest || ''} maxLength={7} onChange={(e) => setField(r.id, 'cest', e.target.value.replace(/\D/g, ''))} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.cfop_padrao || ''} maxLength={4} onChange={(e) => setField(r.id, 'cfop_padrao', e.target.value)} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.origem || ''} maxLength={1} onChange={(e) => setField(r.id, 'origem', e.target.value)} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.cst_padrao || ''} maxLength={3} onChange={(e) => setField(r.id, 'cst_padrao', e.target.value)} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.csosn_padrao || ''} maxLength={3} onChange={(e) => setField(r.id, 'csosn_padrao', e.target.value)} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.cst_ibscbs || ''} maxLength={3} placeholder="000" className={invalidRows[r.id]?.some((m) => m.startsWith('CST IBS')) ? 'border-destructive' : undefined} onChange={(e) => setField(r.id, 'cst_ibscbs', e.target.value.replace(/\D/g, ''))} />
                        </TableCell>
                        <TableCell>
                          <Input value={r.cclasstrib || ''} maxLength={6} placeholder="000001" className={invalidRows[r.id]?.some((m) => m.startsWith('cClassTrib')) ? 'border-destructive' : undefined} onChange={(e) => setField(r.id, 'cclasstrib', e.target.value.replace(/\D/g, ''))} />
                        </TableCell>
                      </TableRow>

                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
