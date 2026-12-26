import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { FNDE_MODALIDADES, formatCurrency } from '@/utils/fndeConstants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Target, TrendingUp, DollarSign, CheckCircle, FileText, Activity } from 'lucide-react';

interface Prefeitura {
  id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
}

interface Matricula {
  modalidade: string;
  quantidade_alunos: number;
}

interface ExecucaoData {
  totalContratado: number;
  totalEntregue: number;
  valorExecutado: number;
  totalContratos: number;
  contratosAtivos: number;
}

const PnaeMetas = () => {
  const [prefeituras, setPrefeituras] = useState<Prefeitura[]>([]);
  const [selectedPrefeitura, setSelectedPrefeitura] = useState('');
  const [anoRef, setAnoRef] = useState(new Date().getFullYear().toString());
  const [diasLetivos, setDiasLetivos] = useState(200);
  const [matriculas, setMatriculas] = useState<Matricula[]>([]);
  const [execucao, setExecucao] = useState<ExecucaoData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await invokePnae('pnae-prefeituras', { body: {} });
      if (data?.prefeituras) setPrefeituras(data.prefeituras);
    };
    fetch();
  }, []);

  useEffect(() => {
    if (!selectedPrefeitura) return;
    const fetchData = async () => {
      setLoading(true);
      const [matriculasRes, execucaoRes] = await Promise.all([
        invokePnae('pnae-termos-compromisso', {
          body: { action: 'get_matriculas', prefeitura_id: selectedPrefeitura, ano_referencia: parseInt(anoRef) },
        }),
        invokePnae('pnae-execucao', {
          body: { action: 'metas-execucao', prefeitura_id: selectedPrefeitura },
        }),
      ]);

      if (matriculasRes.data?.matriculas) {
        setMatriculas(matriculasRes.data.matriculas.map((m: any) => ({ modalidade: m.modalidade, quantidade_alunos: m.quantidade_alunos })));
      } else {
        setMatriculas([]);
      }

      if (execucaoRes.data) {
        setExecucao(execucaoRes.data);
      } else {
        setExecucao(null);
      }

      setLoading(false);
    };
    fetchData();
  }, [selectedPrefeitura, anoRef]);

  const getAlunos = (key: string) => matriculas.find(m => m.modalidade === key)?.quantidade_alunos || 0;

  const totalPnae = FNDE_MODALIDADES.reduce((sum, m) => sum + getAlunos(m.key) * m.perCapitaDia * diasLetivos, 0);
  const metaAF = totalPnae * 0.45;

  const pctContratado = metaAF > 0 ? Math.min((execucao?.totalContratado || 0) / metaAF * 100, 100) : 0;
  const pctExecutado = metaAF > 0 ? Math.min((execucao?.valorExecutado || 0) / metaAF * 100, 100) : 0;

  const getProgressColor = (pct: number) => {
    if (pct >= 80) return 'text-green-600';
    if (pct >= 45) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Metas de Compra — FNDE</h1>
        <p className="text-muted-foreground">Simulador e acompanhamento em tempo real — Resolução FNDE nº 4/2026 (45% Agricultura Familiar)</p>
      </div>

      <div className="flex gap-4 items-end flex-wrap">
        <div className="w-64">
          <Select value={selectedPrefeitura} onValueChange={setSelectedPrefeitura}>
            <SelectTrigger><SelectValue placeholder="Selecione a prefeitura" /></SelectTrigger>
            <SelectContent>
              {prefeituras.map(p => (
                <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-32">
          <Select value={anoRef} onValueChange={setAnoRef}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {[2025, 2026, 2027].map(y => (
                <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="diasLetivosMetas" className="whitespace-nowrap text-sm">Dias Letivos:</Label>
          <Input
            id="diasLetivosMetas"
            type="number"
            min={1}
            max={365}
            value={diasLetivos}
            onChange={e => setDiasLetivos(parseInt(e.target.value) || 200)}
            className="w-20"
          />
        </div>
      </div>

      {selectedPrefeitura && (
        <>
          {/* Meta cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <TrendingUp className="h-8 w-8 text-blue-600" />
                  <div>
                    <p className="text-sm text-muted-foreground">Total Alunos</p>
                    <p className="text-2xl font-bold">{FNDE_MODALIDADES.reduce((s, m) => s + getAlunos(m.key), 0).toLocaleString('pt-BR')}</p>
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
                {/* Contratado vs Meta */}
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

                {/* Executado vs Meta */}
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

              {/* Summary cards */}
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

          {/* Detalhamento por modalidade */}
          <Card>
            <CardHeader>
              <CardTitle>Detalhamento por Modalidade</CardTitle>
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
                      <TableHead className="text-right">Alunos</TableHead>
                      <TableHead className="text-right">Per Capita/Dia</TableHead>
                      <TableHead className="text-right">Fundo Anual ({diasLetivos} dias)</TableHead>
                      <TableHead className="text-right">Total PNAE</TableHead>
                      <TableHead className="text-right">Meta AF (45%)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {FNDE_MODALIDADES.map(m => {
                      const alunos = getAlunos(m.key);
                      const fundoAnual = m.perCapitaDia * diasLetivos;
                      const total = alunos * fundoAnual;
                      const meta = total * 0.45;
                      return (
                        <TableRow key={m.key}>
                          <TableCell className="font-medium">{m.label}</TableCell>
                          <TableCell className="text-right">{alunos.toLocaleString('pt-BR')}</TableCell>
                          <TableCell className="text-right">{formatCurrency(m.perCapitaDia)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(fundoAnual)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(total)}</TableCell>
                          <TableCell className="text-right font-medium text-green-600">{formatCurrency(meta)}</TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow className="font-bold border-t-2">
                      <TableCell>TOTAL</TableCell>
                      <TableCell className="text-right">{FNDE_MODALIDADES.reduce((s, m) => s + getAlunos(m.key), 0).toLocaleString('pt-BR')}</TableCell>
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
        </>
      )}
    </div>
  );
};

export default PnaeMetas;
