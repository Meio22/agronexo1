import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { toast } from '@/hooks/use-toast';
import { FNDE_MODALIDADES, formatCurrency } from '@/utils/fndeConstants';
import { GraduationCap, Save, Target, DollarSign, Activity, FileText, CheckCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface ExecucaoData {
  totalContratado: number;
  totalEntregue: number;
  valorExecutado: number;
  totalContratos: number;
  contratosAtivos: number;
}

const PnaeMatriculas = () => {
  const { pnaeUser } = usePnaeAuth();
  const [matriculas, setMatriculas] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [anoRef] = useState(new Date().getFullYear());
  const [diasLetivos, setDiasLetivos] = useState(200);
  const [termoStatus, setTermoStatus] = useState<string | null>(null);
  const [execucao, setExecucao] = useState<ExecucaoData | null>(null);

  const prefeituraId = pnaeUser?.prefeitura_id;

  useEffect(() => {
    if (!prefeituraId) return;
    const fetchAll = async () => {
      setLoading(true);
      const [matriculasRes, termosRes, execucaoRes] = await Promise.all([
        invokePnae('pnae-termos-compromisso', {
          body: { action: 'get_matriculas', prefeitura_id: prefeituraId, ano_referencia: anoRef },
        }),
        invokePnae('pnae-termos-compromisso', {
          body: { action: 'list', prefeitura_id: prefeituraId },
        }),
        invokePnae('pnae-execucao', {
          body: { action: 'metas-execucao', prefeitura_id: prefeituraId },
        }),
      ]);

      if (matriculasRes.data?.matriculas) {
        const map: Record<string, number> = {};
        matriculasRes.data.matriculas.forEach((m: any) => { map[m.modalidade] = m.quantidade_alunos; });
        setMatriculas(map);
      }

      if (termosRes.data?.termos?.length > 0) {
        const currentTermo = termosRes.data.termos.find((t: any) => t.ano_referencia === anoRef);
        if (currentTermo) setTermoStatus(currentTermo.status);
      }

      if (execucaoRes.data) {
        setExecucao(execucaoRes.data);
      }

      setLoading(false);
    };
    fetchAll();
  }, [prefeituraId, anoRef]);

  const handleSave = async () => {
    if (!prefeituraId) return;
    setSaving(true);
    const matriculasArray = FNDE_MODALIDADES.map(m => ({
      modalidade: m.key,
      quantidade_alunos: matriculas[m.key] || 0,
    }));

    const { error } = await invokePnae('pnae-termos-compromisso', {
      body: { action: 'save_matriculas', prefeitura_id: prefeituraId, ano_referencia: anoRef, matriculas: matriculasArray },
    });

    if (error) {
      toast({ title: 'Erro', description: 'Erro ao salvar matrículas', variant: 'destructive' });
    } else {
      toast({ title: 'Sucesso', description: 'Matrículas salvas com sucesso!' });
    }
    setSaving(false);
  };

  const totalPnae = FNDE_MODALIDADES.reduce((sum, m) => sum + (matriculas[m.key] || 0) * m.perCapitaDia * diasLetivos, 0);
  const metaAF = totalPnae * 0.45;
  const totalAlunos = FNDE_MODALIDADES.reduce((sum, m) => sum + (matriculas[m.key] || 0), 0);

  const pctContratado = metaAF > 0 ? Math.min((execucao?.totalContratado || 0) / metaAF * 100, 100) : 0;
  const pctExecutado = metaAF > 0 ? Math.min((execucao?.valorExecutado || 0) / metaAF * 100, 100) : 0;

  const getProgressColor = (pct: number) => {
    if (pct >= 80) return 'text-green-600';
    if (pct >= 45) return 'text-yellow-600';
    return 'text-red-600';
  };

  if (!prefeituraId) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-foreground">Meta PNAE</h1>
        <Card>
          <CardContent className="pt-6 text-center text-muted-foreground">
            Seu perfil não está vinculado a uma prefeitura. Entre em contato com a Entidade Gestora.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Meta PNAE — {anoRef}</h1>
          <p className="text-muted-foreground">Matrículas, metas e acompanhamento da execução em tempo real</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="diasLetivos" className="whitespace-nowrap text-sm">Dias Letivos:</Label>
            <Input
              id="diasLetivos"
              type="number"
              min={1}
              max={365}
              value={diasLetivos}
              onChange={e => setDiasLetivos(parseInt(e.target.value) || 200)}
              className="w-20"
            />
          </div>
          {termoStatus && (
            <Badge variant={termoStatus === 'aceito' ? 'default' : 'secondary'}>
              Termo: {termoStatus}
            </Badge>
          )}
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <GraduationCap className="h-8 w-8 text-primary" />
              <div>
                <p className="text-sm text-muted-foreground">Total Alunos</p>
                <p className="text-2xl font-bold">{totalAlunos.toLocaleString('pt-BR')}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <DollarSign className="h-8 w-8 text-primary" />
              <div>
                <p className="text-sm text-muted-foreground">Total PNAE</p>
                <p className="text-2xl font-bold">{formatCurrency(totalPnae)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Target className="h-8 w-8 text-green-600" />
              <div>
                <p className="text-sm text-muted-foreground">Meta AF (45%)</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(metaAF)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Execução em tempo real */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Execução da Meta em Tempo Real
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-medium">Contratado AF</span>
                </div>
                <span className={`text-sm font-bold ${getProgressColor(pctContratado)}`}>
                  {pctContratado.toFixed(1)}%
                </span>
              </div>
              <Progress value={pctContratado} className="h-3" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{formatCurrency(execucao?.totalContratado || 0)} contratado</span>
                <span>Meta: {formatCurrency(metaAF)}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <span className="text-sm font-medium">Executado (Entregas Recebidas)</span>
                </div>
                <span className={`text-sm font-bold ${getProgressColor(pctExecutado)}`}>
                  {pctExecutado.toFixed(1)}%
                </span>
              </div>
              <Progress value={pctExecutado} className="h-3" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{formatCurrency(execucao?.valorExecutado || 0)} executado</span>
                <span>Meta: {formatCurrency(metaAF)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t">
            <div className="text-center p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Contratos Ativos</p>
              <p className="text-lg font-bold">{execucao?.contratosAtivos || 0}</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Total Contratos</p>
              <p className="text-lg font-bold">{execucao?.totalContratos || 0}</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Valor Contratado</p>
              <p className="text-lg font-bold text-blue-600">{formatCurrency(execucao?.totalContratado || 0)}</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Valor Executado</p>
              <p className="text-lg font-bold text-green-600">{formatCurrency(execucao?.valorExecutado || 0)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de matrículas */}
      <Card>
        <CardHeader>
          <CardTitle>Matrículas por Modalidade de Ensino</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Modalidade</TableHead>
                  <TableHead className="w-32">Qtd. Alunos</TableHead>
                  <TableHead className="text-right">Per Capita/Dia</TableHead>
                  <TableHead className="text-right">Fundo Anual ({diasLetivos} dias)</TableHead>
                  <TableHead className="text-right">Total PNAE</TableHead>
                  <TableHead className="text-right">Meta AF (45%)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {FNDE_MODALIDADES.map(m => {
                  const alunos = matriculas[m.key] || 0;
                  const fundoAnual = m.perCapitaDia * diasLetivos;
                  const total = alunos * fundoAnual;
                  const meta = total * 0.45;
                  return (
                    <TableRow key={m.key}>
                      <TableCell className="font-medium">{m.label}</TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          value={alunos || ''}
                          onChange={e => setMatriculas(prev => ({ ...prev, [m.key]: parseInt(e.target.value) || 0 }))}
                          className="w-28"
                        />
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(m.perCapitaDia)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(fundoAnual)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(total)}</TableCell>
                      <TableCell className="text-right font-medium text-green-600">{formatCurrency(meta)}</TableCell>
                    </TableRow>
                  );
                })}
                <TableRow className="font-bold border-t-2">
                  <TableCell>TOTAL</TableCell>
                  <TableCell className="text-center">{totalAlunos.toLocaleString('pt-BR')}</TableCell>
                  <TableCell />
                  <TableCell />
                  <TableCell className="text-right">{formatCurrency(totalPnae)}</TableCell>
                  <TableCell className="text-right text-green-600">{formatCurrency(metaAF)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PnaeMatriculas;
