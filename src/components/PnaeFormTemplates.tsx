import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Download, FileText, Printer } from 'lucide-react';

// Anexo I - Modelo de Projeto de Venda Individual
export const ProjetoVendaIndividual = () => {
  const handleDownload = () => {
    const content = `
ANEXO I - PROJETO DE VENDA PARA AGRICULTURA FAMILIAR
PROGRAMA NACIONAL DE ALIMENTAÇÃO ESCOLAR - PNAE

1. IDENTIFICAÇÃO DO AGRICULTOR FAMILIAR
Nome: _________________________________________________
CPF: _________________ RG: __________________________
Endereço: _____________________________________________
Cidade: _________________ UF: ____ CEP: ______________
Telefone: ________________ Email: ____________________

2. DECLARAÇÃO DE APTIDÃO
□ DAP Nº: ____________________________________________
□ CAF Nº: ____________________________________________
Data de Emissão: _____________ Validade: _____________

3. IDENTIFICAÇÃO DA PROPRIEDADE
Endereço da Propriedade: _____________________________
Área Total: _________ hectares
Área de Produção: _________ hectares

4. PRODUTOS OFERTADOS
┌─────────────────────────────────────────────────────────────────┐
│ Produto | Unidade | Quantidade | Preço Unit. | Valor Total     │
├─────────────────────────────────────────────────────────────────┤
│         │         │            │             │                 │
│         │         │            │             │                 │
│         │         │            │             │                 │
│         │         │            │             │                 │
│         │         │            │             │                 │
└─────────────────────────────────────────────────────────────────┘

VALOR TOTAL DO PROJETO: R$ _____________ (máximo R$ 40.000,00)

5. CRONOGRAMA DE ENTREGAS
Período de fornecimento: _____ / _____ / _____ a _____ / _____ / _____

┌─────────────────────────────────────────────────────────────────┐
│ Mês     | Produto        | Quantidade | Entrega Prevista       │
├─────────────────────────────────────────────────────────────────┤
│         │                │            │                        │
│         │                │            │                        │
│         │                │            │                        │
└─────────────────────────────────────────────────────────────────┘

6. DECLARAÇÕES E COMPROMISSOS
Declaro que:
□ Possuo capacidade técnica e operacional para fornecer os produtos
□ Os produtos atendem às normas sanitárias vigentes
□ Cumprirei rigorosamente o cronograma de entregas
□ Os preços estão compatíveis com o mercado regional
□ Não ultrapasso o limite de R$ 40.000,00 por DAP/CAF/ano/EE

Local e Data: _________________, _____ de _____________ de _____

_________________________________________________
Assinatura do Agricultor Familiar

DOCUMENTOS ANEXOS OBRIGATÓRIOS:
□ Cópia da DAP ou CAF válida
□ Cópia do CPF
□ Certidões negativas de débitos
□ Comprovante de endereço
□ Certificações (quando aplicável)
    `;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Projeto_Venda_Individual_PNAE.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Anexo I - Projeto de Venda Individual
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Modelo oficial para agricultores familiares individuais (limite R$ 40.000)
          </p>
          <div className="flex gap-2">
            <Button onClick={handleDownload} size="sm">
              <Download className="h-4 w-4 mr-2" />
              Baixar Formulário
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Anexo II - Habilitação de Agricultores
export const HabilitacaoAgricultor = () => {
  const handleDownload = () => {
    const content = `
ANEXO II - HABILITAÇÃO DE AGRICULTORES FAMILIARES
PROGRAMA NACIONAL DE ALIMENTAÇÃO ESCOLAR - PNAE

1. DADOS DO AGRICULTOR
Nome Completo: ________________________________________
CPF: _________________ RG: ____________________________
Data de Nascimento: _____ / _____ / _____
Estado Civil: _________________________________________
Profissão: ___________________________________________

2. ENDEREÇO RESIDENCIAL
Logradouro: __________________________________________
Nº: _______ Complemento: ______________________________
Bairro: _____________________________________________
Cidade: _________________ UF: ____ CEP: ______________
Telefone: ________________ Celular: __________________
Email: ______________________________________________

3. DADOS DA PROPRIEDADE
Endereço da Propriedade: _____________________________
Município: ___________________________________________
Área Total: _________ hectares
Área Agriculturável: _________ hectares
Situação da Terra: □ Própria □ Arrendada □ Parceria □ Assentamento

4. DOCUMENTAÇÃO APRESENTADA
□ DAP - Declaração de Aptidão ao PRONAF Nº: _____________
   Data de Emissão: _____________ Validade: ____________

□ CAF - Cadastro Nacional da Agricultura Familiar Nº: ___
   Data de Emissão: _____________ Validade: ____________

□ CPF
□ Documento de Identidade
□ Comprovante de Residência
□ Certidão Negativa de Débitos - Receita Federal
□ Certidão Negativa de Débitos - INSS
□ Certidão Negativa de Débitos - FGTS
□ Certidão Negativa Trabalhista

5. PRODUTOS A SEREM FORNECIDOS
Principal Atividade Produtiva: ________________________
Produtos Cultivados: __________________________________
___________________________________________________
Experiência na Atividade: _______ anos
Técnicas de Produção: □ Convencional □ Orgânica □ Agroecológica

6. CERTIFICAÇÕES E LICENÇAS
□ Certificação Orgânica - Certificadora: _______________
□ Licença Sanitária Nº: _____________________________
□ Registro no IMA/ADAB: _____________________________
□ Outras: ___________________________________________

7. DECLARAÇÃO DE VERACIDADE
Declaro, sob as penas da lei, que as informações prestadas 
são verdadeiras e comprometo-me a comunicar qualquer alteração.

Local e Data: _________________, _____ de _____________ de _____

_________________________________________________
Assinatura do Agricultor Familiar

_________________________________________________
Assinatura do Responsável pela Habilitação

PARECER DA ENTIDADE EXECUTORA:
□ HABILITADO   □ NÃO HABILITADO

Justificativa: ______________________________________
_________________________________________________

Data: _____ / _____ / _____

_________________________________________________
Assinatura e Carimbo do Responsável Técnico
    `;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Habilitacao_Agricultor_PNAE.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Anexo II - Habilitação de Agricultor
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Formulário para qualificação e habilitação de agricultores familiares
          </p>
          <div className="flex gap-2">
            <Button onClick={handleDownload} size="sm">
              <Download className="h-4 w-4 mr-2" />
              Baixar Formulário
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Anexo III - Organizações (Cooperativas/Associações)
export const HabilitacaoOrganizacao = () => {
  const handleDownload = () => {
    const content = `
ANEXO III - HABILITAÇÃO DE ORGANIZAÇÕES DA AGRICULTURA FAMILIAR
PROGRAMA NACIONAL DE ALIMENTAÇÃO ESCOLAR - PNAE

1. IDENTIFICAÇÃO DA ORGANIZAÇÃO
Razão Social: ________________________________________
Nome Fantasia: ______________________________________
CNPJ: ______________________________________________
Inscrição Estadual: ________________________________
Inscrição Municipal: _______________________________

2. ENDEREÇO DA SEDE
Logradouro: _________________________________________
Nº: _______ Complemento: _____________________________
Bairro: ____________________________________________
Cidade: _________________ UF: ____ CEP: _____________
Telefone: ________________ Fax: ____________________
Email: _____________________________________________
Site: ______________________________________________

3. REPRESENTAÇÃO LEGAL
Nome do Representante: _______________________________
CPF: _________________ RG: __________________________
Cargo: _____________________________________________
Endereço: __________________________________________

4. DADOS DA ORGANIZAÇÃO
Tipo: □ Cooperativa □ Associação □ Grupo Formal
Data de Constituição: _____ / _____ / _____
Nº de Associados/Cooperados: _________________________
Nº de Agricultores Familiares: ______________________
Principal Atividade: _______________________________

5. DOCUMENTAÇÃO APRESENTADA
□ CNPJ atualizado
□ Estatuto Social registrado
□ Ata de eleição da diretoria atual
□ Comprovante de endereço
□ Certidão Negativa de Débitos - Receita Federal
□ Certidão Negativa de Débitos - INSS  
□ Certidão Negativa de Débitos - FGTS
□ Certidão de Regularidade do FGTS
□ Certidão Negativa Trabalhista

6. DAP/CAF DA ORGANIZAÇÃO
□ DAP Jurídica Nº: ___________________________________
□ CAF Jurídica Nº: ___________________________________
Data de Emissão: _____________ Validade: ______________

7. RELAÇÃO DE AGRICULTORES PARTICIPANTES
┌─────────────────────────────────────────────────────────────────┐
│ Nome              | CPF           | DAP/CAF        | Município  │
├─────────────────────────────────────────────────────────────────┤
│                   │               │                │            │
│                   │               │                │            │
│                   │               │                │            │
│                   │               │                │            │
│                   │               │                │            │
└─────────────────────────────────────────────────────────────────┘

8. CAPACIDADE OPERACIONAL
Estrutura de Armazenamento: □ Própria □ Terceirizada
Capacidade (toneladas): ____________________________
Veículos para Transporte: ___________________________
Equipamentos Disponíveis: ____________________________

9. EXPERIÊNCIA EM FORNECIMENTO
Já forneceu para programas governamentais?
□ Sim □ Não

Se sim, especificar:
PAA: □ Sim □ Não    Período: ________________________
PNAE: □ Sim □ Não   Período: ________________________  
Outros: ___________________________________________

10. PRODUTOS A SEREM FORNECIDOS
Principais Produtos: _______________________________
_________________________________________________
Capacidade de Fornecimento Mensal: ___________________
Período de Safra: __________________________________
Certificações: □ Orgânico □ Fair Trade □ Outros

11. DECLARAÇÃO DA ORGANIZAÇÃO
Declaramos que a organização possui capacidade técnica,
operacional e idoneidade para fornecer os produtos conforme
especificações do edital, responsabilizando-nos solidariamente
pelo cumprimento das obrigações.

Local e Data: _________________, _____ de _____________ de _____

_________________________________________________
Nome e Assinatura do Representante Legal

_________________________________________________
Carimbo da Organização

PARECER DA ENTIDADE EXECUTORA:
□ HABILITADA   □ NÃO HABILITADA

Justificativa: ____________________________________
________________________________________________

Data: _____ / _____ / _____

_________________________________________________
Assinatura e Carimbo do Responsável Técnico
    `;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Habilitacao_Organizacao_PNAE.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Anexo III - Habilitação de Organizações
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Formulário para cooperativas, associações e grupos formais (limite R$ 6 milhões)
          </p>
          <div className="flex gap-2">
            <Button onClick={handleDownload} size="sm">
              <Download className="h-4 w-4 mr-2" />
              Baixar Formulário
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Anexo IV - Planilha de Produtos e Preços
export const PlanilhaProdutos = () => {
  const handleDownload = () => {
    const content = `
ANEXO IV - PLANILHA DE PRODUTOS E PREÇOS
PROGRAMA NACIONAL DE ALIMENTAÇÃO ESCOLAR - PNAE

1. IDENTIFICAÇÃO DO FORNECEDOR
Nome/Razão Social: ___________________________________
CPF/CNPJ: __________________________________________
DAP/CAF Nº: _______________________________________

2. PRODUTOS OFERTADOS - DETALHAMENTO

┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Item │ Produto              │ Especificação      │ Unidade │ Qtd Mensal │ Preço Unit │ Valor Mensal │ Safra  │
├─────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│  01  │                      │                    │         │            │            │              │        │
│  02  │                      │                    │         │            │            │              │        │
│  03  │                      │                    │         │            │            │              │        │
│  04  │                      │                    │         │            │            │              │        │
│  05  │                      │                    │         │            │            │              │        │
│  06  │                      │                    │         │            │            │              │        │
│  07  │                      │                    │         │            │            │              │        │
│  08  │                      │                    │         │            │            │              │        │
│  09  │                      │                    │         │            │            │              │        │
│  10  │                      │                    │         │            │            │              │        │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

VALOR TOTAL ANUAL: R$ _____________

3. ESPECIFICAÇÕES TÉCNICAS DETALHADAS

Produto 1: _______________________________________
Características: ________________________________
Embalagem: ____________________________________
Validade: ____________________________________
Certificações: ______________________________

Produto 2: _______________________________________
Características: ________________________________
Embalagem: ____________________________________
Validade: ____________________________________
Certificações: ______________________________

[Repetir para cada produto]

4. CRONOGRAMA DE FORNECIMENTO

┌─────────────────────────────────────────────────────────────────┐
│ Mês       │ Produtos Disponíveis                              │
├─────────────────────────────────────────────────────────────────┤
│ Janeiro   │                                                   │
│ Fevereiro │                                                   │
│ Março     │                                                   │
│ Abril     │                                                   │
│ Maio      │                                                   │
│ Junho     │                                                   │
│ Julho     │                                                   │
│ Agosto    │                                                   │
│ Setembro  │                                                   │
│ Outubro   │                                                   │
│ Novembro  │                                                   │
│ Dezembro  │                                                   │
└─────────────────────────────────────────────────────────────────┘

5. PESQUISA DE PREÇOS REALIZADA
Data da Pesquisa: _____ / _____ / _____

Fontes Consultadas:
□ Mercado Local: ___________________________________
□ Feira Livre: ____________________________________
□ CEASA/CEAGESP: ___________________________________
□ Supermercados: ___________________________________
□ Sites Especializados: ___________________________

6. DECLARAÇÃO DE PREÇOS
Declaro que os preços apresentados:
□ Estão compatíveis com o mercado regional
□ Consideram a qualidade diferenciada dos produtos
□ Incluem custos de produção e logística
□ São competitivos e justos
□ Respeitam os limites legais estabelecidos

Local e Data: _________________, _____ de _____________ de _____

_________________________________________________
Assinatura do Fornecedor

OBSERVAÇÕES DA ENTIDADE EXECUTORA:
_________________________________________________
_________________________________________________
_________________________________________________

Data: _____ / _____ / _____

_________________________________________________
Assinatura do Responsável pela Avaliação
    `;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Planilha_Produtos_Precos_PNAE.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Anexo IV - Planilha de Produtos e Preços
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Planilha detalhada para especificação de produtos, preços e cronograma
          </p>
          <div className="flex gap-2">
            <Button onClick={handleDownload} size="sm">
              <Download className="h-4 w-4 mr-2" />
              Baixar Planilha
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Checklist de Documentos
export const ChecklistDocumentos = () => {
  const handleDownload = () => {
    const content = `
CHECKLIST DE DOCUMENTOS PARA PARTICIPAÇÃO NO PNAE
PROGRAMA NACIONAL DE ALIMENTAÇÃO ESCOLAR

═══════════════════════════════════════════════════════════════════

AGRICULTOR INDIVIDUAL
═══════════════════════════════════════════════════════════════════

DOCUMENTOS PESSOAIS:
□ DAP (Declaração de Aptidão ao PRONAF) válida OU
□ CAF (Cadastro Nacional da Agricultura Familiar) válido
□ CPF
□ RG ou documento oficial com foto
□ Comprovante de endereço atualizado

CERTIDÕES NEGATIVAS (dentro do prazo de validade):
□ Certidão Negativa de Débitos - Receita Federal
□ Certidão Negativa de Débitos - INSS
□ Certidão Negativa de Débitos - FGTS  
□ Certidão Negativa Trabalhista (TST)

PROJETO DE VENDA:
□ Anexo I preenchido e assinado
□ Especificação detalhada dos produtos
□ Cronograma de entregas
□ Preços compatíveis com mercado regional
□ Valor total não superior a R$ 40.000,00

DOCUMENTOS ESPECÍFICOS (quando aplicável):
□ Certificação orgânica ou agroecológica
□ Licença sanitária (produtos processados)
□ Registro no órgão competente (produtos origem animal)

═══════════════════════════════════════════════════════════════════

COOPERATIVAS E ASSOCIAÇÕES
═══════════════════════════════════════════════════════════════════

DOCUMENTOS DA ORGANIZAÇÃO:
□ CNPJ atualizado
□ Estatuto social registrado em cartório
□ Ata de eleição da diretoria vigente
□ DAP Jurídica válida OU CAF Jurídica válida
□ Comprovante de endereço da sede

CERTIDÕES NEGATIVAS DA PESSOA JURÍDICA:
□ Certidão Negativa de Débitos - Receita Federal
□ Certidão Negativa de Débitos - INSS
□ Certidão Negativa de Débitos - FGTS
□ Certidão de Regularidade do FGTS
□ Certidão Negativa Trabalhista

DOCUMENTOS DOS AGRICULTORES PARTICIPANTES:
□ Relação nominal com CPF de cada agricultor
□ DAP ou CAF individual de cada participante
□ Comprovante que são agricultores familiares

PROJETO DE VENDA:
□ Anexo III preenchido e assinado pelo representante
□ Capacidade operacional demonstrada
□ Valor total não superior a R$ 6.000.000,00

═══════════════════════════════════════════════════════════════════

GRUPOS INFORMAIS (2 a 19 agricultores)
═══════════════════════════════════════════════════════════════════

DOCUMENTOS DE CADA PARTICIPANTE:
□ DAP ou CAF individual válida
□ CPF de todos os participantes
□ Documento de identidade

DOCUMENTAÇÃO DO GRUPO:
□ Termo de compromisso assinado por todos
□ Designação de representante responsável
□ Declaração de participação voluntária
□ Projeto de venda conjunto

LIMITES E REGRAS:
□ Cada agricultor respeitando limite de R$ 40.000,00
□ Mínimo 2, máximo 19 participantes
□ Todos com DAP/CAF válida

═══════════════════════════════════════════════════════════════════

PRODUTOS ESPECÍFICOS
═══════════════════════════════════════════════════════════════════

PRODUTOS IN NATURA:
□ Especificação de qualidade e características
□ Informações sobre sazonalidade
□ Métodos de produção (convencional/orgânico)

PRODUTOS DE ORIGEM ANIMAL:
□ Certificado de inspeção sanitária (SIM, SIE ou SIF)
□ Licença sanitária do estabelecimento
□ Laudos microbiológicos (quando necessário)

PRODUTOS PROCESSADOS:
□ Registro no órgão competente (ANVISA, Ministério da Agricultura)
□ Licença de funcionamento
□ Alvará sanitário
□ Rótulo aprovado

PRODUTOS ORGÂNICOS/AGROECOLÓGICOS:
□ Certificação por organismo credenciado pelo MAPA OU
□ Declaração de conformidade (OCS - Organização de Controle Social)

═══════════════════════════════════════════════════════════════════

ORIENTAÇÕES FINAIS
═══════════════════════════════════════════════════════════════════

PRAZOS IMPORTANTES:
- Validade das certidões: verificar prazos específicos
- DAP: válida por 5 anos
- CAF: válida por 5 anos
- Entrega de documentos: conforme edital da chamada pública

DICAS:
✓ Organize todos os documentos antes da chamada pública
✓ Mantenha cópias autenticadas quando necessário
✓ Verifique sempre os prazos de validade
✓ Procure assistência técnica em caso de dúvidas
✓ Acompanhe os editais no site da prefeitura/secretaria

Para mais informações:
- Site do FNDE: www.gov.br/fnde
- Portal da Agricultura Familiar
- Secretaria Municipal de Educação
    `;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Checklist_Documentos_PNAE.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Checklist Completo de Documentos
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Lista completa de verificação para todas as modalidades de participação
          </p>
          <div className="flex gap-2">
            <Button onClick={handleDownload} size="sm">
              <Download className="h-4 w-4 mr-2" />
              Baixar Checklist
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};