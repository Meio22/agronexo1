import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { 
  Info, 
  DollarSign, 
  Calendar, 
  Users, 
  CheckCircle, 
  AlertTriangle, 
  FileText, 
  Truck, 
  Scale,
  ShieldCheck,
  Download,
  Calculator,
  ClipboardList,
  Building2,
  Megaphone,
  HandCoins,
  Leaf,
  Eye,
  BookOpen,
  Hash,
  Target,
  Clock,
  MapPin,
  Award
} from 'lucide-react';

import {
  ProjetoVendaIndividual,
  HabilitacaoAgricultor,
  HabilitacaoOrganizacao,
  PlanilhaProdutos,
  ChecklistDocumentos
} from '@/components/PnaeFormTemplates';

const PnaeGuidelines = () => {
  const [calculatorValues, setCalculatorValues] = useState({
    valorTotal: '',
    percentualAF: ''
  });

  const calculateMinimumAF = () => {
    const total = parseFloat(calculatorValues.valorTotal) || 0;
    const minimum = total * 0.45;
    return minimum.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const calculateAvailableValue = () => {
    const total = parseFloat(calculatorValues.valorTotal) || 0;
    const currentPercent = parseFloat(calculatorValues.percentualAF) || 0;
    const used = total * (currentPercent / 100);
    const minimum = total * 0.45;
    const available = minimum - used;
    return available > 0 ? available.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ 0,00';
  };

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      {/* Header Section */}
      <div className="bg-gradient-primary rounded-lg p-8 mb-8 text-white">
        <div className="flex items-center gap-4">
          <ShieldCheck className="h-12 w-12" />
          <div>
            <h1 className="text-4xl font-bold mb-2">Manual Completo PNAE</h1>
            <p className="text-lg opacity-90">
              Programa Nacional de Alimentação Escolar - Guia definitivo para agricultura familiar
            </p>
          </div>
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid gap-6 md:grid-cols-3 mb-8">
        <Alert className="border-primary/20 bg-primary/5">
          <Info className="h-4 w-4 text-primary" />
          <AlertTitle className="text-primary">Sobre o PNAE</AlertTitle>
          <AlertDescription>
            O PNAE oferece alimentação escolar e educação nutricional, destinando no mínimo 45% dos recursos à agricultura familiar.
          </AlertDescription>
        </Alert>

        <Alert className="border-yellow-500/20 bg-yellow-50 dark:bg-yellow-500/5">
          <AlertTriangle className="h-4 w-4 text-yellow-600" />
          <AlertTitle className="text-yellow-800 dark:text-yellow-600">Limite Atualizado</AlertTitle>
          <AlertDescription className="text-yellow-700 dark:text-yellow-600">
            <span className="font-bold">R$ 40.000</span> por DAP/ano (Res. CD/FNDE nº 06/2020, alt. pela nº 21/2021)
          </AlertDescription>
        </Alert>

        <Alert className="border-green-500/20 bg-green-50 dark:bg-green-500/5">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertTitle className="text-green-800 dark:text-green-600">CAF Disponível</AlertTitle>
          <AlertDescription className="text-green-700 dark:text-green-600">
            Cadastro Nacional da Agricultura Familiar agora disponível como alternativa à DAP
          </AlertDescription>
        </Alert>
      </div>

      {/* Tabs Section */}
      <Tabs defaultValue="overview" className="space-y-6">
        <div className="bg-card border rounded-lg p-2">
          <ScrollArea className="w-full">
            <TabsList className="grid w-full grid-cols-10 min-w-[1000px] bg-transparent gap-1">
              <TabsTrigger value="overview" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Visão Geral
              </TabsTrigger>
              <TabsTrigger value="formularios" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Formulários
              </TabsTrigger>
              <TabsTrigger value="modalidades" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Modalidades
              </TabsTrigger>
              <TabsTrigger value="chamadas" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Chamadas Públicas
              </TabsTrigger>
              <TabsTrigger value="documentacao" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Documentação
              </TabsTrigger>
              <TabsTrigger value="precos" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Preços e Limites
              </TabsTrigger>
              <TabsTrigger value="produtos" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Produtos
              </TabsTrigger>
              <TabsTrigger value="entrega" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Entrega
              </TabsTrigger>
              <TabsTrigger value="controle" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Controle
              </TabsTrigger>
              <TabsTrigger value="ferramentas" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Ferramentas
              </TabsTrigger>
            </TabsList>
          </ScrollArea>
        </div>

        <TabsContent value="overview">
          <div className="space-y-8">
            {/* Estatísticas Principais */}
            <div className="grid gap-6 md:grid-cols-3">
              <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 rounded-full bg-primary/10">
                      <DollarSign className="h-8 w-8 text-primary" />
                    </div>
                    <div>
                      <p className="text-3xl font-bold text-primary">R$ 40.000</p>
                      <p className="text-sm text-muted-foreground">Limite individual/ano</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Por DAP/CAF por Entidade Executora (Resolução CD/FNDE nº 06/2020, alterada pela nº 21/2021)
                  </p>
                </CardContent>
              </Card>

              <Card className="border-secondary/20 bg-gradient-to-br from-secondary/5 to-transparent">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 rounded-full bg-secondary/10">
                      <Building2 className="h-8 w-8 text-secondary" />
                    </div>
                    <div>
                      <p className="text-3xl font-bold text-secondary">R$ 6 mi</p>
                      <p className="text-sm text-muted-foreground">Organizações/ano</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Por CNPJ por Entidade Executora (Cooperativas, Associações, etc.)
                  </p>
                </CardContent>
              </Card>

              <Card className="border-green-500/20 bg-gradient-to-br from-green-500/5 to-transparent">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 rounded-full bg-green-500/10">
                      <Target className="h-8 w-8 text-green-600" />
                    </div>
                    <div>
                      <p className="text-3xl font-bold text-green-600">45%</p>
                      <p className="text-sm text-muted-foreground">Mínimo obrigatório</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Percentual mínimo dos recursos PNAE para agricultura familiar
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Seções Principais */}
            <div className="grid gap-8 lg:grid-cols-2">
              <Card className="h-fit">
                <CardHeader className="bg-primary/5 rounded-t-lg">
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-primary" />
                    Requisitos de Elegibilidade
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-500/5 border border-green-200 dark:border-green-500/20">
                      <CheckCircle className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">DAP ou CAF válida</p>
                        <p className="text-sm text-muted-foreground">
                          Declaração de Aptidão ao PRONAF ou Cadastro Nacional da Agricultura Familiar
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-500/5 border border-green-200 dark:border-green-500/20">
                      <CheckCircle className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">Área até 4 módulos fiscais</p>
                        <p className="text-sm text-muted-foreground">
                          Propriedade dentro do limite da agricultura familiar
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-500/5 border border-green-200 dark:border-green-500/20">
                      <CheckCircle className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">Renda bruta familiar anual</p>
                        <p className="text-sm text-muted-foreground">
                          Até R$ 500.000,00 (Lei nº 11.326/2006)
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-500/5 border border-green-200 dark:border-green-500/20">
                      <CheckCircle className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">Mão de obra familiar</p>
                        <p className="text-sm text-muted-foreground">
                          Mão de obra predominantemente familiar
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="h-fit">
                <CardHeader className="bg-secondary/5 rounded-t-lg">
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-secondary" />
                    Cronograma Típico
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <span className="text-sm font-medium">Publicação do edital</span>
                      <Badge variant="outline">Janeiro-Março</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <span className="text-sm font-medium">Entrega de projetos</span>
                      <Badge variant="outline">15-30 dias</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <span className="text-sm font-medium">Habilitação</span>
                      <Badge variant="outline">30-45 dias</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <span className="text-sm font-medium">Contratos</span>
                      <Badge variant="outline">Abril-Maio</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <span className="text-sm font-medium">Execução</span>
                      <Badge variant="secondary">Ano letivo</Badge>
                    </div>
                  </div>
                  
                  <Alert className="mt-4">
                    <Info className="h-4 w-4" />
                    <AlertDescription className="text-sm">
                      Cronogramas podem variar conforme a Entidade Executora
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="formularios">
          <div className="space-y-8">
            <div className="text-center">
              <div className="flex items-center justify-center gap-3 mb-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <FileText className="h-8 w-8 text-primary" />
                </div>
                <h2 className="text-3xl font-bold">Formulários e Anexos</h2>
              </div>
              <p className="text-muted-foreground max-w-2xl mx-auto">
                Baixe os modelos oficiais baseados no Caderno de Compras da Agricultura Familiar do FNDE
              </p>
            </div>

            <Alert className="border-primary/20 bg-primary/5">
              <Download className="h-4 w-4 text-primary" />
              <AlertTitle className="text-primary">Modelos Baseados no Manual Oficial</AlertTitle>
              <AlertDescription>
                Formulários padrão conforme Caderno de Compras da Agricultura Familiar - FNDE
              </AlertDescription>
            </Alert>

            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-2">
              <ProjetoVendaIndividual />
              <HabilitacaoAgricultor />
              <HabilitacaoOrganizacao />
              <PlanilhaProdutos />
            </div>

            <div className="mt-8">
              <ChecklistDocumentos />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="modalidades">
          <div className="space-y-8">
            <div className="text-center">
              <div className="flex items-center justify-center gap-3 mb-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <Users className="h-8 w-8 text-primary" />
                </div>
                <h2 className="text-3xl font-bold">Modalidades de Participação</h2>
              </div>
              <p className="text-muted-foreground max-w-3xl mx-auto">
                Conheça as diferentes formas de participar do PNAE e escolha a modalidade mais adequada ao seu perfil
              </p>
            </div>

            <div className="grid gap-8 lg:grid-cols-1 xl:grid-cols-1 max-w-6xl mx-auto">
              <Card className="border-primary/20 hover:border-primary/40 transition-colors">
                <CardHeader className="bg-gradient-to-r from-primary/5 to-primary/10 rounded-t-lg">
                  <CardTitle className="flex items-center gap-3">
                    <div className="p-2 rounded-full bg-primary/20">
                      <Hash className="h-6 w-6 text-primary" />
                    </div>
                    Individual
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold text-lg mb-4 text-primary">Características:</h4>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Agricultor familiar com DAP/CAF individual</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Limite máximo: R$ 40.000/ano por EE</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Documentação simplificada</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Processo de habilitação mais ágil</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg mb-4 text-secondary">Vantagens:</h4>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Menor burocracia</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Pagamento direto</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Flexibilidade na produção</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Autonomia nas decisões</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-secondary/20 hover:border-secondary/40 transition-colors">
                <CardHeader className="bg-gradient-to-r from-secondary/5 to-secondary/10 rounded-t-lg">
                  <CardTitle className="flex items-center gap-3">
                    <div className="p-2 rounded-full bg-secondary/20">
                      <Building2 className="h-6 w-6 text-secondary" />
                    </div>
                    Organizações (Cooperativas/Associações)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold text-lg mb-4 text-primary">Características:</h4>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">CNPJ ativo e regularizado</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Limite máximo: R$ 6 milhões/ano por EE</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Capacidade organizativa demonstrada</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Responsabilidade solidária</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg mb-4 text-secondary">Vantagens:</h4>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Maior volume de comercialização</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Diversificação de produtos</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Economia de escala</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Fortalecimento institucional</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-accent/20 hover:border-accent/40 transition-colors">
                <CardHeader className="bg-gradient-to-r from-accent/5 to-accent/10 rounded-t-lg">
                  <CardTitle className="flex items-center gap-3">
                    <div className="p-2 rounded-full bg-accent/20">
                      <Users className="h-6 w-6 text-accent" />
                    </div>
                    Grupos Informais
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold text-lg mb-4 text-primary">Características:</h4>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Mínimo 2, máximo 19 agricultores</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Limite individual: R$ 40.000/ano por EE</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Representante responsável</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-1 shrink-0" />
                          <span className="text-sm">Não necessita CNPJ</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg mb-4 text-secondary">Requisitos:</h4>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Todos com DAP/CAF válida</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Termo de compromisso assinado</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Identificação do representante</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="h-4 w-4 text-secondary mt-1 shrink-0" />
                          <span className="text-sm">Declaração de participação voluntária</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Alert className="max-w-4xl mx-auto">
              <Info className="h-4 w-4" />
              <AlertTitle>Importante</AlertTitle>
              <AlertDescription>
                Cada modalidade tem procedimentos específicos. Escolha a modalidade mais adequada 
                ao seu perfil produtivo e organizacional.
              </AlertDescription>
            </Alert>
          </div>
        </TabsContent>

        <TabsContent value="chamadas">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Megaphone className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Chamadas Públicas</h2>
            </div>

            <Alert>
              <Info className="h-4 w-4" />
              <AlertTitle>Processo Obrigatório</AlertTitle>
              <AlertDescription>
                A aquisição da agricultura familiar é feita exclusivamente por chamada pública, 
                dispensada a licitação (Art. 14 da Lei nº 11.947/2009)
              </AlertDescription>
            </Alert>

            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Fases da Chamada Pública</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                      <div className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">1</div>
                      <div>
                        <p className="font-semibold">Publicação do Edital</p>
                        <p className="text-sm text-muted-foreground">Divulgação com antecedência mínima de 20 dias</p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                      <div className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">2</div>
                      <div>
                        <p className="font-semibold">Recebimento de Projetos</p>
                        <p className="text-sm text-muted-foreground">Entrega dos projetos de venda pelos agricultores</p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                      <div className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">3</div>
                      <div>
                        <p className="font-semibold">Habilitação</p>
                        <p className="text-sm text-muted-foreground">Análise documental e conformidade dos projetos</p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                      <div className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">4</div>
                      <div>
                        <p className="font-semibold">Seleção</p>
                        <p className="text-sm text-muted-foreground">Aplicação dos critérios de priorização</p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                      <div className="bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">5</div>
                      <div>
                        <p className="font-semibold">Contratação</p>
                        <p className="text-sm text-muted-foreground">Formalização dos contratos de aquisição</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Critérios de Priorização</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Assentados da Reforma Agrária</span>
                        <Badge>1º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Comunidades Tradicionais</span>
                        <Badge>2º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Quilombolas</span>
                        <Badge>3º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Indígenas</span>
                        <Badge>4º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Produtos Orgânicos/Agroecológicos</span>
                        <Badge>5º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Grupos Formais (Cooperativas)</span>
                        <Badge>6º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Grupos Informais</span>
                        <Badge>7º</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Fornecedores Locais</span>
                        <Badge>8º</Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Conteúdo do Edital</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ul className="text-sm space-y-2">
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Gêneros alimentícios demandados</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Quantidades e especificações técnicas</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Cronograma de entregas</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Locais de entrega</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Documentos necessários</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Critérios de classificação</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <span>Valores de referência</span>
                      </li>
                    </ul>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="documentacao">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Documentação Completa</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2 mb-6">
              <Alert className="border-blue-200 bg-blue-50">
                <Info className="h-4 w-4 text-blue-600" />
                <AlertTitle className="text-blue-800">DAP vs CAF</AlertTitle>
                <AlertDescription className="text-blue-700">
                  <strong>CAF</strong> (Cadastro Nacional da Agricultura Familiar) substitui a DAP para novos cadastros. 
                  DAPs existentes continuam válidas até o vencimento.
                </AlertDescription>
              </Alert>

              <Alert className="border-orange-200 bg-orange-50">
                <AlertTriangle className="h-4 w-4 text-orange-600" />
                <AlertTitle className="text-orange-800">Prazo de Validade</AlertTitle>
                <AlertDescription className="text-orange-700">
                  DAP: 5 anos | CAF: 5 anos | Certidões: verificar prazos específicos
                </AlertDescription>
              </Alert>
            </div>

            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Documentos por Modalidade</CardTitle>
                </CardHeader>
                <CardContent>
                  <Tabs defaultValue="individual" className="space-y-4">
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="individual">Individual</TabsTrigger>
                      <TabsTrigger value="organizacoes">Organizações</TabsTrigger>
                      <TabsTrigger value="grupos">Grupos Informais</TabsTrigger>
                    </TabsList>

                    <TabsContent value="individual" className="space-y-4">
                      <h4 className="font-semibold">Agricultor Individual</h4>
                      <div className="grid gap-3">
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">DAP ou CAF Pessoa Física</p>
                            <p className="text-xs text-muted-foreground">Válida na data da chamada pública</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">CPF</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Projeto de Venda</p>
                            <p className="text-xs text-muted-foreground">Conforme modelo do Anexo I</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Certidões Negativas</p>
                            <p className="text-xs text-muted-foreground">Receita Federal, INSS, FGTS, Trabalhista</p>
                          </div>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="organizacoes" className="space-y-4">
                      <h4 className="font-semibold">Cooperativas e Associações</h4>
                      <div className="grid gap-3">
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">DAP ou CAF Pessoa Jurídica</p>
                            <p className="text-xs text-muted-foreground">Da organização</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">CNPJ atualizado</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Estatuto Social</p>
                            <p className="text-xs text-muted-foreground">Registrado na Junta Comercial</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Ata de Eleição da Diretoria</p>
                            <p className="text-xs text-muted-foreground">Vigente</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Relação dos Agricultores</p>
                            <p className="text-xs text-muted-foreground">Com DAP/CAF de cada fornecedor</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Certidões Negativas PJ</p>
                            <p className="text-xs text-muted-foreground">Receita Federal, INSS, FGTS da organização</p>
                          </div>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="grupos" className="space-y-4">
                      <h4 className="font-semibold">Grupos Informais</h4>
                      <div className="grid gap-3">
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">DAP/CAF de todos os participantes</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Termo de Compromisso</p>
                            <p className="text-xs text-muted-foreground">Assinado por todos os participantes</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">Designação do Representante</p>
                            <p className="text-xs text-muted-foreground">Responsável pela entrega</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">CPF de todos os participantes</p>
                          </div>
                        </div>
                      </div>
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Documentos de Qualidade Específicos</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Produtos de Origem Animal</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Certificado de inspeção sanitária (SIM, SIE ou SIF)
                        </li>
                        <li className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Licença sanitária do estabelecimento
                        </li>
                        <li className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Laudos microbiológicos (quando aplicável)
                        </li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Produtos Processados</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Licença de funcionamento
                        </li>
                        <li className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Alvará sanitário
                        </li>
                        <li className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Rótulo aprovado pelo órgão competente
                        </li>
                      </ul>
                    </div>
                  </div>

                  <Alert className="mt-4">
                    <Leaf className="h-4 w-4" />
                    <AlertTitle>Produtos Orgânicos/Agroecológicos</AlertTitle>
                    <AlertDescription>
                      Certificação por organismo credenciado pelo MAPA ou declaração de conformidade 
                      para organizações de controle social (OCS).
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="precos">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <DollarSign className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Preços e Limites Atualizados</h2>
            </div>

            <div className="grid gap-6">
              <div className="grid gap-4 md:grid-cols-3">
                <Card className="border-primary/20">
                  <CardHeader className="text-center">
                    <CardTitle className="text-3xl font-bold text-primary">R$ 40.000</CardTitle>
                    <CardDescription>Individual por DAP/CAF/ano/EE</CardDescription>
                  </CardHeader>
                  <CardContent className="text-center">
                    <Badge className="mb-2">Resolução CD/FNDE nº 06/2020</Badge>
                    <p className="text-xs text-muted-foreground">
                      Alterada pela Resolução CD/FNDE nº 21/2021
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-primary/20">
                  <CardHeader className="text-center">
                    <CardTitle className="text-3xl font-bold text-primary">R$ 6 mi</CardTitle>
                    <CardDescription>Organizações por CNPJ/ano/EE</CardDescription>
                  </CardHeader>
                  <CardContent className="text-center">
                    <Badge variant="secondary" className="mb-2">Cooperativas/Associações</Badge>
                    <p className="text-xs text-muted-foreground">
                      Sem limite por agricultor individual
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-green-200">
                  <CardHeader className="text-center">
                    <CardTitle className="text-3xl font-bold text-green-600">45%</CardTitle>
                    <CardDescription>Percentual mínimo obrigatório</CardDescription>
                  </CardHeader>
                  <CardContent className="text-center">
                    <Badge variant="outline" className="mb-2 border-green-500 text-green-700">Lei nº 11.947/2009</Badge>
                    <p className="text-xs text-muted-foreground">
                      Do total dos recursos PNAE
                    </p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Metodologia de Preços</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Alert>
                      <Info className="h-4 w-4" />
                      <AlertTitle>Pesquisa de Preços Obrigatória</AlertTitle>
                      <AlertDescription>
                        A EE deve realizar pesquisa prévia de preços para estabelecer valores de referência
                      </AlertDescription>
                    </Alert>
                    
                    <div className="space-y-3">
                      <h4 className="font-semibold">Fontes de Pesquisa:</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          <div>
                            <span className="font-medium">Mercados locais e regionais</span>
                            <p className="text-xs text-muted-foreground">Mínimo 3 estabelecimentos</p>
                          </div>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          <div>
                            <span className="font-medium">Feiras livres e produtores</span>
                            <p className="text-xs text-muted-foreground">Preços diretos ao consumidor</p>
                          </div>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          <div>
                            <span className="font-medium">CEAGESP, CEASA e similares</span>
                            <p className="text-xs text-muted-foreground">Preços de atacado regionais</p>
                          </div>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          <div>
                            <span className="font-medium">Sites especializados</span>
                            <p className="text-xs text-muted-foreground">CONAB, FGV, outras fontes</p>
                          </div>
                        </li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Critérios de Precificação</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div>
                        <h4 className="font-semibold mb-2">Fatores Considerados:</h4>
                        <ul className="text-sm space-y-2">
                          <li className="flex items-center gap-2">
                            <Scale className="h-4 w-4 text-blue-500" />
                            Qualidade e características do produto
                          </li>
                          <li className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-blue-500" />
                            Sazonalidade e disponibilidade
                          </li>
                          <li className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-blue-500" />
                            Proximidade geográfica (reduz logística)
                          </li>
                          <li className="flex items-center gap-2">
                            <Award className="h-4 w-4 text-blue-500" />
                            Certificações especiais (orgânico, fair trade)
                          </li>
                          <li className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-blue-500" />
                            Aspectos sociais (assentados, quilombolas)
                          </li>
                        </ul>
                      </div>

                      <Alert className="border-yellow-200 bg-yellow-50">
                        <AlertTriangle className="h-4 w-4 text-yellow-600" />
                        <AlertDescription className="text-yellow-700 text-sm">
                          <strong>Produtos orgânicos/agroecológicos</strong> podem ter preços até 30% 
                          superiores aos convencionais, conforme Resolução CD/FNDE nº 04/2015.
                        </AlertDescription>
                      </Alert>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Cálculo do Valor Disponível</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground mb-4">
                      Use esta calculadora para verificar se ainda há recursos disponíveis:
                    </p>
                    
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="valorTotal">Valor Total do Recurso PNAE (R$)</Label>
                        <Input
                          id="valorTotal"
                          type="number"
                          placeholder="Ex: 100000"
                          value={calculatorValues.valorTotal}
                          onChange={(e) => setCalculatorValues(prev => ({...prev, valorTotal: e.target.value}))}
                        />
                      </div>
                      
                      <div>
                        <Label htmlFor="percentualAF">% já utilizado com AF</Label>
                        <Input
                          id="percentualAF"
                          type="number"
                          placeholder="Ex: 15"
                          max="100"
                          value={calculatorValues.percentualAF}
                          onChange={(e) => setCalculatorValues(prev => ({...prev, percentualAF: e.target.value}))}
                        />
                      </div>

                      <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                        <div className="flex justify-between">
                          <span className="text-sm">Mínimo obrigatório (45%):</span>
                          <span className="font-bold">{calculateMinimumAF()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm">Ainda disponível:</span>
                          <span className="font-bold text-green-600">{calculateAvailableValue()}</span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Documentação de Preços</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <h4 className="font-semibold">A EE deve manter:</h4>
                    <ul className="text-sm space-y-2">
                      <li className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-500" />
                        Planilhas de pesquisa de preços
                      </li>
                      <li className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-500" />
                        Comprovantes das fontes consultadas
                      </li>
                      <li className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-500" />
                        Fotos dos produtos e preços
                      </li>
                      <li className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-500" />
                        Atas de reuniões de definição
                      </li>
                      <li className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-500" />
                        Justificativas de eventuais variações
                      </li>
                    </ul>

                    <Alert className="mt-4">
                      <Clock className="h-4 w-4" />
                      <AlertDescription className="text-sm">
                        A pesquisa deve ser realizada <strong>no máximo 6 meses</strong> antes da chamada pública.
                      </AlertDescription>
                    </Alert>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="produtos">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Leaf className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Produtos e Sazonalidade</h2>
            </div>

            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Categorias de Produtos Prioritários</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3 text-green-700">In Natura</h4>
                      <ul className="text-sm space-y-1">
                        <li>• Frutas de mesa e polpas</li>
                        <li>• Hortaliças folhosas</li>
                        <li>• Legumes e tubérculos</li>
                        <li>• Cereais e leguminosas</li>
                        <li>• Ervas aromáticas e temperos</li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3 text-blue-700">Processados</h4>
                      <ul className="text-sm space-y-1">
                        <li>• Produtos panificados</li>
                        <li>• Laticínios (queijos, iogurtes)</li>
                        <li>• Conservas e doces</li>
                        <li>• Farinhas e massas</li>
                        <li>• Produtos cárneos</li>
                      </ul>
                    </div>
                  </div>

                  <Alert className="mt-4">
                    <Leaf className="h-4 w-4" />
                    <AlertTitle>Produtos Orgânicos/Agroecológicos</AlertTitle>
                    <AlertDescription>
                      Recebem prioridade na seleção e podem ter preços diferenciados (até 30% superior).
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Calendário de Sazonalidade (Referência Nacional)</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-6">
                    <div>
                      <h4 className="font-semibold mb-3">Primeiro Semestre (Jan-Jun)</h4>
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <p className="text-sm font-medium text-green-600">Janeiro - Março</p>
                          <ul className="text-xs space-y-1">
                            <li>• Manga, abacaxi, melancia</li>
                            <li>• Milho verde, feijão</li>
                            <li>• Quiabo, maxixe</li>
                          </ul>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-green-600">Abril - Junho</p>
                          <ul className="text-xs space-y-1">
                            <li>• Laranja, tangerina</li>
                            <li>• Batata-doce, inhame</li>
                            <li>• Couve, alface</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Segundo Semestre (Jul-Dez)</h4>
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <p className="text-sm font-medium text-green-600">Julho - Setembro</p>
                          <ul className="text-xs space-y-1">
                            <li>• Banana, goiaba</li>
                            <li>• Tomate, pimentão</li>
                            <li>• Brócolis, couve-flor</li>
                          </ul>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-green-600">Outubro - Dezembro</p>
                          <ul className="text-xs space-y-1">
                            <li>• Abacate, jabuticaba</li>
                            <li>• Abobrinha, berinjela</li>
                            <li>• Rúcula, acelga</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>

                  <Alert className="mt-4 border-blue-200 bg-blue-50">
                    <Calendar className="h-4 w-4 text-blue-600" />
                    <AlertDescription className="text-blue-700 text-sm">
                      <strong>Importante:</strong> A sazonalidade varia conforme a região. 
                      Consulte sempre o calendário agrícola local.
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Especificações Técnicas</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Todos os produtos devem atender às especificações estabelecidas no edital:
                  </p>
                  
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-2">Produtos In Natura</h4>
                      <ul className="text-sm space-y-1">
                        <li>• Estado de maturação adequado</li>
                        <li>• Ausência de pragas e doenças</li>
                        <li>• Tamanho e coloração uniformes</li>
                        <li>• Sem danos mecânicos</li>
                        <li>• Limpos e secos</li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-2">Produtos Processados</h4>
                      <ul className="text-sm space-y-1">
                        <li>• Registro no órgão competente</li>
                        <li>• Rotulagem nutricional completa</li>
                        <li>• Prazo de validade adequado</li>
                        <li>• Embalagem íntegra</li>
                        <li>• Condições de armazenamento</li>
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="entrega">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Truck className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Condições de Entrega</h2>
            </div>

            <div className="grid gap-6">
              <div className="grid gap-4 md:grid-cols-2">
                <Alert>
                  <Clock className="h-4 w-4" />
                  <AlertTitle>Prazos de Entrega</AlertTitle>
                  <AlertDescription>
                    <strong>In natura:</strong> até 15 dias após solicitação<br/>
                    <strong>Processados:</strong> até 30 dias após solicitação<br/>
                    <strong>Sazonais:</strong> conforme cronograma de safra
                  </AlertDescription>
                </Alert>

                <Alert>
                  <MapPin className="h-4 w-4" />
                  <AlertTitle>Locais de Entrega</AlertTitle>
                  <AlertDescription>
                    Definidos no edital: escolas, depósitos da Secretaria de Educação 
                    ou outros locais especificados pela EE.
                  </AlertDescription>
                </Alert>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Condições dos Produtos na Entrega</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Qualidade</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Produtos frescos e em perfeito estado
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Conformes às especificações técnicas
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Dentro do prazo de validade
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Livres de contaminação
                        </li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Embalagem e Transporte</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Embalagens adequadas e higienizadas
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Identificação clara dos produtos
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Transporte em condições sanitárias
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Temperatura adequada (quando aplicável)
                        </li>
                      </ul>
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <div>
                    <h4 className="font-semibold mb-3">Documentação na Entrega</h4>
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="bg-gray-50 p-3 rounded">
                        <p className="font-medium text-sm">Nota Fiscal</p>
                        <p className="text-xs text-muted-foreground">Ou cupom fiscal do produtor</p>
                      </div>
                      <div className="bg-gray-50 p-3 rounded">
                        <p className="font-medium text-sm">Termo de Recebimento</p>
                        <p className="text-xs text-muted-foreground">Assinado pelas partes</p>
                      </div>
                      <div className="bg-gray-50 p-3 rounded">
                        <p className="font-medium text-sm">Certificações</p>
                        <p className="text-xs text-muted-foreground">Quando aplicável (orgânicos)</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Cronograma e Logística</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Planejamento de Entregas</h4>
                      <ul className="text-sm space-y-2">
                        <li>• Cronograma definido no contrato</li>
                        <li>• Comunicação prévia (48h antecedência)</li>
                        <li>• Horários comerciais (8h às 17h)</li>
                        <li>• Responsável técnico para recebimento</li>
                        <li>• Possibilidade de reagendamento</li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Controle de Qualidade</h4>
                      <ul className="text-sm space-y-2">
                        <li>• Inspeção visual no recebimento</li>
                        <li>• Verificação de quantidades</li>
                        <li>• Teste de conformidade</li>
                        <li>• Rejeição de produtos inadequados</li>
                        <li>• Registro de não-conformidades</li>
                      </ul>
                    </div>
                  </div>

                  <Alert className="mt-4">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Não Conformidades</AlertTitle>
                    <AlertDescription>
                      Produtos que não atendem às especificações podem ser rejeitados. 
                      O fornecedor tem prazo de 48h para substituição.
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="controle">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Eye className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Controle e Fiscalização</h2>
            </div>

            <div className="grid gap-6">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5" />
                      Órgãos de Controle
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-3">
                      <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                        <ShieldCheck className="h-5 w-5 text-blue-600 mt-0.5" />
                        <div>
                          <p className="font-semibold text-sm">FNDE</p>
                          <p className="text-xs text-muted-foreground">
                            Fundo Nacional de Desenvolvimento da Educação - Órgão gestor
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                        <ShieldCheck className="h-5 w-5 text-blue-600 mt-0.5" />
                        <div>
                          <p className="font-semibold text-sm">TCU</p>
                          <p className="text-xs text-muted-foreground">
                            Tribunal de Contas da União - Controle externo
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                        <ShieldCheck className="h-5 w-5 text-blue-600 mt-0.5" />
                        <div>
                          <p className="font-semibold text-sm">CGU</p>
                          <p className="text-xs text-muted-foreground">
                            Controladoria-Geral da União - Auditoria interna
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                        <Users className="h-5 w-5 text-green-600 mt-0.5" />
                        <div>
                          <p className="font-semibold text-sm">CAE</p>
                          <p className="text-xs text-muted-foreground">
                            Conselho de Alimentação Escolar - Controle social
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ClipboardList className="h-5 w-5" />
                      Principais Verificações
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-start gap-2">
                        <Target className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Percentual mínimo 45%</p>
                          <p className="text-xs text-muted-foreground">Cumprimento da obrigação legal</p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-2">
                        <FileText className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Documentação</p>
                          <p className="text-xs text-muted-foreground">Chamadas públicas, contratos, notas fiscais</p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-2">
                        <Scale className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Qualidade dos produtos</p>
                          <p className="text-xs text-muted-foreground">Conformidade com especificações</p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-2">
                        <DollarSign className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Preços praticados</p>
                          <p className="text-xs text-muted-foreground">Compatibilidade com mercado regional</p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-2">
                        <Calendar className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Cronogramas</p>
                          <p className="text-xs text-muted-foreground">Cumprimento de prazos de entrega</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>CAE - Conselho de Alimentação Escolar</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Alert className="border-green-200 bg-green-50">
                    <Users className="h-4 w-4 text-green-600" />
                    <AlertTitle className="text-green-800">Papel Fundamental</AlertTitle>
                    <AlertDescription className="text-green-700">
                      O CAE é o principal órgão de controle social, composto por representantes de diversos segmentos.
                    </AlertDescription>
                  </Alert>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Composição do CAE</h4>
                      <ul className="text-sm space-y-1">
                        <li>• 1 representante do Poder Executivo</li>
                        <li>• 2 representantes dos professores</li>
                        <li>• 2 representantes dos pais de alunos</li>
                        <li>• 1 representante de outros segmentos</li>
                        <li>• 1 representante dos alunos (ensino médio)</li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Atribuições</h4>
                      <ul className="text-sm space-y-1">
                        <li>• Acompanhar aplicação dos recursos</li>
                        <li>• Fiscalizar qualidade dos produtos</li>
                        <li>• Avaliar cardápios e aceitabilidade</li>
                        <li>• Receber e apurar denúncias</li>
                        <li>• Elaborar relatório anual</li>
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Prestação de Contas e Documentação</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Documentos Obrigatórios</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-500" />
                          Editais de chamadas públicas
                        </li>
                        <li className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-500" />
                          Projetos de venda recebidos
                        </li>
                        <li className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-500" />
                          Contratos de aquisição
                        </li>
                        <li className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-500" />
                          Notas fiscais e comprovantes
                        </li>
                        <li className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-500" />
                          Relatórios de execução
                        </li>
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Sistemas de Controle</h4>
                      <ul className="text-sm space-y-2">
                        <li className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-green-500" />
                          SiGPC Contas Online (FNDE)
                        </li>
                        <li className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-green-500" />
                          Sistema de Prestação de Contas
                        </li>
                        <li className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-green-500" />
                          Relatórios sintéticos anuais
                        </li>
                        <li className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-green-500" />
                          Demonstrativos de execução
                        </li>
                      </ul>
                    </div>
                  </div>

                  <Alert className="mt-4">
                    <Clock className="h-4 w-4" />
                    <AlertTitle>Prazos</AlertTitle>
                    <AlertDescription>
                      <strong>Prestação de contas:</strong> até 28/02 do ano seguinte ao recebimento dos recursos<br/>
                      <strong>Relatório do CAE:</strong> até 31/12 de cada ano
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>

              <Alert className="border-red-200 bg-red-50">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                <AlertTitle className="text-red-800">Sanções por Descumprimento</AlertTitle>
                <AlertDescription className="text-red-700 space-y-2">
                  <p><strong>Penalidades aplicáveis:</strong></p>
                  <ul className="text-sm space-y-1 mt-2">
                    <li>• Suspensão dos repasses federais</li>
                    <li>• Devolução dos recursos ao FNDE</li>
                    <li>• Abertura de Tomada de Contas Especial</li>
                    <li>• Impossibilidade de celebrar convênios</li>
                    <li>• Inscrição no CADIN (inadimplência federal)</li>
                  </ul>
                </AlertDescription>
              </Alert>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="ferramentas">
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Calculator className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold">Ferramentas e Recursos</h2>
            </div>

            <div className="grid gap-6">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Calculator className="h-5 w-5" />
                      Calculadora PNAE
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="totalRecursos">Recursos Totais PNAE (R$)</Label>
                        <Input
                          id="totalRecursos"
                          type="number"
                          placeholder="Ex: 150000"
                          value={calculatorValues.valorTotal}
                          onChange={(e) => setCalculatorValues(prev => ({...prev, valorTotal: e.target.value}))}
                        />
                      </div>
                      
                      <div>
                        <Label htmlFor="percentualAtual">% Atual com AF</Label>
                        <Input
                          id="percentualAtual"
                          type="number"
                          placeholder="Ex: 25"
                          max="100"
                          value={calculatorValues.percentualAF}
                          onChange={(e) => setCalculatorValues(prev => ({...prev, percentualAF: e.target.value}))}
                        />
                      </div>

                      <div className="bg-gradient-to-r from-blue-50 to-green-50 p-4 rounded-lg space-y-2">
                        <div className="flex justify-between">
                          <span className="text-sm font-medium">Valor mínimo obrigatório:</span>
                          <span className="font-bold text-green-600">{calculateMinimumAF()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm font-medium">Ainda necessário:</span>
                          <span className="font-bold text-blue-600">{calculateAvailableValue()}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between">
                          <span className="text-sm">Status:</span>
                          <Badge className={parseFloat(calculatorValues.percentualAF) >= 45 ? "bg-green-500" : "bg-red-500"}>
                            {parseFloat(calculatorValues.percentualAF) >= 45 ? "✓ Conforme" : "⚠ Adequar"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ClipboardList className="h-5 w-5" />
                      Checklist Completo
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-64">
                      <div className="space-y-3">
                        <div>
                          <h4 className="font-semibold text-sm mb-2">Antes da Chamada Pública</h4>
                          <ul className="text-xs space-y-1">
                            <li>☐ DAP/CAF válida e atualizada</li>
                            <li>☐ Certidões negativas em dia</li>
                            <li>☐ Definição dos produtos a ofertar</li>
                            <li>☐ Pesquisa de preços no mercado</li>
                            <li>☐ Planejamento de produção</li>
                          </ul>
                        </div>

                        <div>
                          <h4 className="font-semibold text-sm mb-2">Elaboração do Projeto</h4>
                          <ul className="text-xs space-y-1">
                            <li>☐ Preenchimento completo do Anexo I</li>
                            <li>☐ Verificação dos limites de venda</li>
                            <li>☐ Cronograma de entregas realista</li>
                            <li>☐ Especificações técnicas corretas</li>
                            <li>☐ Cálculo de preços competitivos</li>
                          </ul>
                        </div>

                        <div>
                          <h4 className="font-semibold text-sm mb-2">Execução do Contrato</h4>
                          <ul className="text-xs space-y-1">
                            <li>☐ Cumprimento do cronograma</li>
                            <li>☐ Qualidade conforme especificado</li>
                            <li>☐ Documentação de entregas</li>
                            <li>☐ Comunicação com a EE</li>
                            <li>☐ Emissão de notas fiscais</li>
                          </ul>
                        </div>
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Download className="h-5 w-5" />
                    Downloads e Links Úteis
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Documentos Oficiais</h4>
                      <div className="space-y-2">
                        <Button 
                          size="sm" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/programas/pnae/manuais-e-cartilhas/CadernoDeComprasAF_PNAE.pdf', '_blank')}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Caderno de Compras AF - FNDE
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.in.gov.br/en/web/dou/-/resolucao-n-6-de-8-de-maio-de-2020-255619485', '_blank')}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          Resolução CD/FNDE nº 06/2020
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l11947.htm', '_blank')}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          Lei nº 11.947/2009
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.in.gov.br/en/web/dou/-/resolucao-n-21-de-16-de-novembro-de-2021-361669084', '_blank')}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          Resolução CD/FNDE nº 21/2021
                        </Button>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Sistemas e Portais</h4>
                      <div className="space-y-2">
                        <Button 
                          size="sm" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.gov.br/fnde/pt-br', '_blank')}
                        >
                          <BookOpen className="h-4 w-4 mr-2" />
                          Portal FNDE
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://smap14.mda.gov.br/dap/index_dap.html', '_blank')}
                        >
                          <Users className="h-4 w-4 mr-2" />
                          Sistema DAP Online
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.gov.br/agricultura/pt-br/assuntos/agricultura-familiar/cadastro-nacional-da-agricultura-familiar', '_blank')}
                        >
                          <Users className="h-4 w-4 mr-2" />
                          Sistema CAF
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.conab.gov.br/info-agro/precos', '_blank')}
                        >
                          <Scale className="h-4 w-4 mr-2" />
                          Consulta de Preços CONAB
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/programas/pnae', '_blank')}
                        >
                          <Info className="h-4 w-4 mr-2" />
                          Portal PNAE Oficial
                        </Button>
                      </div>
                    </div>
                  </div>

                  <Separator className="my-6" />

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="font-semibold mb-3">Órgãos de Apoio</h4>
                      <div className="space-y-2">
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.gov.br/incra/pt-br', '_blank')}
                        >
                          <Building2 className="h-4 w-4 mr-2" />
                          INCRA
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.gov.br/agricultura/pt-br', '_blank')}
                        >
                          <Leaf className="h-4 w-4 mr-2" />
                          Ministério da Agricultura
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.contag.org.br/', '_blank')}
                        >
                          <Users className="h-4 w-4 mr-2" />
                          CONTAG
                        </Button>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-3">Capacitação e Cursos</h4>
                      <div className="space-y-2">
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.escolavirtual.gov.br/catalogo', '_blank')}
                        >
                          <BookOpen className="h-4 w-4 mr-2" />
                          Escola Virtual Gov
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://ead.senar.org.br/', '_blank')}
                        >
                          <BookOpen className="h-4 w-4 mr-2" />
                          EAD SENAR
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="w-full justify-start"
                          onClick={() => window.open('https://www.embrapa.br/capacitacao', '_blank')}
                        >
                          <Award className="h-4 w-4 mr-2" />
                          Capacitação EMBRAPA
                        </Button>
                      </div>
                    </div>
                  </div>

                  <Alert className="mt-6 border-blue-200 bg-blue-50">
                    <Info className="h-4 w-4 text-blue-600" />
                    <AlertTitle className="text-blue-800">Suporte Técnico Gratuito</AlertTitle>
                    <AlertDescription className="text-blue-700">
                      <div className="space-y-2 mt-2">
                        <p><strong>ATER (Assistência Técnica e Extensão Rural):</strong> Procure a EMATER de sua região</p>
                        <p><strong>Sindicatos Rurais:</strong> Orientação sobre DAP/CAF e documentação</p>
                        <p><strong>Cooperativas Locais:</strong> Suporte para organizações coletivas</p>
                        <p><strong>Secretarias Municipais:</strong> Agricultura ou Desenvolvimento Rural</p>
                        <p><strong>FNDE:</strong> 0800 616161 (Segunda a sexta, 8h às 20h)</p>
                      </div>
                    </AlertDescription>
                  </Alert>

                  <Alert className="mt-4 border-green-200 bg-green-50">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <AlertTitle className="text-green-800">Dica Importante</AlertTitle>
                    <AlertDescription className="text-green-700">
                      Mantenha-se sempre atualizado através dos canais oficiais. As normativas do PNAE 
                      podem ser alteradas e é fundamental acompanhar as mudanças para garantir conformidade.
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Base Legal Atualizada</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid gap-3 text-sm">
                      <div className="flex justify-between items-center p-2 bg-gray-50 rounded">
                        <span className="font-medium">Lei nº 11.947/2009</span>
                        <Badge variant="secondary">PNAE</Badge>
                      </div>
                      <div className="flex justify-between items-center p-2 bg-gray-50 rounded">
                        <span className="font-medium">Lei nº 11.326/2006</span>
                        <Badge variant="secondary">Agricultura Familiar</Badge>
                      </div>
                      <div className="flex justify-between items-center p-2 bg-blue-50 rounded">
                        <span className="font-medium">Res. CD/FNDE nº 06/2020</span>
                        <Badge>Atual</Badge>
                      </div>
                      <div className="flex justify-between items-center p-2 bg-blue-50 rounded">
                        <span className="font-medium">Res. CD/FNDE nº 21/2021</span>
                        <Badge>Alteração</Badge>
                      </div>
                      <div className="flex justify-between items-center p-2 bg-green-50 rounded">
                        <span className="font-medium">Res. CD/FNDE nº 04/2015</span>
                        <Badge className="bg-green-500">Orgânicos</Badge>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground mt-4">
                      <strong>Última atualização:</strong> Resolução CD/FNDE nº 21/2021 
                      alterou o limite individual de R$ 20.000 para R$ 40.000 por DAP/ano/EE
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default PnaeGuidelines;