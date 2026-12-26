import jsPDF from 'jspdf';

export interface ContractTemplateData {
  numeroContrato?: string;
  numeroChamadaPublica?: string;
  ano?: string;
  municipio?: string;
  cnpjPrefeitura?: string;
  nomePrefeito?: string;
  cooperativaNome?: string;
  cooperativaCnpj?: string;
  representanteLegal?: string;
  valorTotal?: string;
  produtos?: { descricao: string; unidade: string; quantidade: number; valorUnitario: number; valorTotal: number }[];
  dataContrato?: string;
}

const MARGIN_LEFT = 25;
const MARGIN_RIGHT = 25;
const PAGE_WIDTH = 210;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

function p(val: string | undefined, placeholder: string): string {
  return val && val.trim() ? val : placeholder;
}

export function generateContractTemplatePDF(data?: ContractTemplateData) {
  const d = data || {};
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 20;

  const checkPage = (needed: number = 12) => {
    if (y + needed > 280) {
      doc.addPage();
      y = 20;
    }
  };

  const title = (text: string) => {
    checkPage(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(text, PAGE_WIDTH / 2, y, { align: 'center' });
    y += 8;
  };

  const subtitle = (text: string) => {
    checkPage(10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(text, MARGIN_LEFT, y);
    y += 6;
  };

  const body = (text: string) => {
    checkPage(10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(text, CONTENT_WIDTH);
    for (const line of lines) {
      checkPage(5);
      doc.text(line, MARGIN_LEFT, y);
      y += 4.5;
    }
    y += 2;
  };

  const mun = p(d.municipio, '[NOME DO MUNICÍPIO]');
  const cnpjPref = p(d.cnpjPrefeitura, '[CNPJ DA PREFEITURA]');
  const prefeito = p(d.nomePrefeito, '[NOME DO PREFEITO(A)]');
  const coop = p(d.cooperativaNome, '[NOME DA COOPERATIVA/ASSOCIAÇÃO]');
  const cnpjCoop = p(d.cooperativaCnpj, '[CNPJ DA COOPERATIVA]');
  const repr = p(d.representanteLegal, '[REPRESENTANTE LEGAL]');
  const nContrato = p(d.numeroContrato, '[Nº DO CONTRATO]');
  const nChamada = p(d.numeroChamadaPublica, '[Nº DA CHAMADA PÚBLICA]');
  const ano = p(d.ano, '[ANO]');
  const valor = p(d.valorTotal, '[VALOR TOTAL]');
  const dataC = p(d.dataContrato, '[DATA]');

  // Header
  title('CONTRATO ADMINISTRATIVO');
  title(`Nº ${nContrato}`);
  y += 2;

  body(`Contrato que entre si celebram o MUNICÍPIO DE ${mun}, pessoa jurídica de direito público interno, inscrita no CNPJ nº ${cnpjPref}, representada pelo(a) Prefeito(a) Municipal, ${prefeito}, doravante denominada CONTRATANTE, e a ${coop}, inscrita no CNPJ sob o nº ${cnpjCoop}, representada por ${repr}, doravante denominada CONTRATADA.`);

  // Cláusula 1
  subtitle('CLÁUSULA PRIMEIRA – DO OBJETO');
  body(`O presente contrato tem por objeto a aquisição de gêneros alimentícios da Agricultura Familiar e do Empreendedor Familiar Rural, destinados ao atendimento do Programa Nacional de Alimentação Escolar – PNAE, conforme Chamada Pública nº ${nChamada}/${ano}, em conformidade com a Lei nº 11.947/2009 e Resolução CD/FNDE nº 4/2026.`);

  // Cláusula 2
  subtitle('CLÁUSULA SEGUNDA – DOS PRODUTOS E QUANTIDADES');
  body('Os gêneros alimentícios a serem fornecidos, com suas respectivas quantidades e valores, são os constantes na tabela abaixo:');

  // Table
  if (d.produtos && d.produtos.length > 0) {
    checkPage(30);
    const colWidths = [60, 20, 25, 25, 30];
    const headers = ['Produto', 'Unid.', 'Qtde', 'Valor Unit.', 'Valor Total'];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    let x = MARGIN_LEFT;
    for (let i = 0; i < headers.length; i++) {
      doc.rect(x, y - 3, colWidths[i], 6);
      doc.text(headers[i], x + 1, y);
      x += colWidths[i];
    }
    y += 5;
    doc.setFont('helvetica', 'normal');
    for (const prod of d.produtos) {
      checkPage(8);
      x = MARGIN_LEFT;
      const vals = [
        prod.descricao,
        prod.unidade,
        String(prod.quantidade),
        prod.valorUnitario.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        prod.valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
      ];
      for (let i = 0; i < vals.length; i++) {
        doc.rect(x, y - 3, colWidths[i], 6);
        doc.text(vals[i].substring(0, 20), x + 1, y);
        x += colWidths[i];
      }
      y += 5;
    }
    y += 3;
  } else {
    body('[TABELA DE PRODUTOS A SER PREENCHIDA]');
  }

  // Cláusula 3
  subtitle('CLÁUSULA TERCEIRA – DO VALOR');
  body(`O valor total do presente contrato é de ${valor}, conforme os valores unitários e quantidades estabelecidos na Cláusula Segunda.`);

  // Cláusula 4
  subtitle('CLÁUSULA QUARTA – DO PRAZO DE VIGÊNCIA');
  body(`O presente contrato terá vigência a partir da data de sua assinatura até 31 de dezembro de ${ano}, podendo ser prorrogado mediante Termo Aditivo, conforme legislação vigente.`);

  // Cláusula 5
  subtitle('CLÁUSULA QUINTA – DAS ENTREGAS');
  body('A CONTRATADA deverá efetuar as entregas dos gêneros alimentícios nos locais, dias e quantidades estabelecidos pela CONTRATANTE, de acordo com o cronograma de entrega previamente definido, observando os padrões de qualidade exigidos pela legislação sanitária.');

  // Cláusula 6
  subtitle('CLÁUSULA SEXTA – DO LOCAL DE ENTREGA');
  body('Os produtos deverão ser entregues nos pontos de distribuição determinados pela Secretaria de Educação do Município, conforme endereços e horários a serem comunicados pela CONTRATANTE.');

  // Cláusula 7
  subtitle('CLÁUSULA SÉTIMA – DO RECEBIMENTO');
  body('Os gêneros alimentícios serão recebidos provisoriamente para verificação de conformidade e definitivamente após aprovação dos produtos quanto à qualidade, quantidade e especificações. A CONTRATANTE poderá recusar produtos que não atendam às exigências.');

  // Cláusula 8
  subtitle('CLÁUSULA OITAVA – DO PAGAMENTO');
  body('O pagamento será efetuado em até 30 (trinta) dias após a entrega dos produtos, mediante apresentação de Nota Fiscal, atesto de recebimento e documentação fiscal regular da CONTRATADA. O pagamento será realizado por meio de transferência bancária.');

  // Cláusula 9
  subtitle('CLÁUSULA NONA – DOS RECURSOS FINANCEIROS');
  body('As despesas decorrentes do presente contrato correrão por conta dos recursos repassados pelo Fundo Nacional de Desenvolvimento da Educação – FNDE, destinados ao Programa Nacional de Alimentação Escolar – PNAE, e recursos próprios do município quando necessário.');

  // Cláusula 10
  subtitle('CLÁUSULA DÉCIMA – DAS OBRIGAÇÕES DA CONTRATANTE');
  body('Compete à CONTRATANTE: a) Acompanhar e fiscalizar a execução do contrato; b) Comunicar à CONTRATADA qualquer irregularidade; c) Efetuar os pagamentos devidos; d) Fornecer o cronograma de entregas; e) Designar servidor responsável pelo recebimento e conferência dos produtos.');

  // Cláusula 11
  subtitle('CLÁUSULA DÉCIMA PRIMEIRA – DAS OBRIGAÇÕES DA CONTRATADA');
  body('Compete à CONTRATADA: a) Fornecer os gêneros alimentícios conforme especificações; b) Cumprir o cronograma de entregas; c) Manter a regularidade fiscal durante a vigência do contrato; d) Substituir produtos rejeitados; e) Responsabilizar-se pelo transporte e acondicionamento adequado dos produtos; f) Manter a documentação dos agricultores familiares atualizada.');

  // Cláusula 12
  subtitle('CLÁUSULA DÉCIMA SEGUNDA – DA QUALIDADE DOS PRODUTOS');
  body('Os gêneros alimentícios deverão atender aos padrões de qualidade estabelecidos pela legislação sanitária vigente, devendo estar dentro do prazo de validade, em embalagens adequadas e íntegras, com rotulagem conforme as normas do Ministério da Saúde e ANVISA.');

  // Cláusula 13
  subtitle('CLÁUSULA DÉCIMA TERCEIRA – DA SUBSTITUIÇÃO DE PRODUTOS');
  body('Quando houver impossibilidade de entrega de algum produto por motivo de safra, caso fortuito ou força maior, a CONTRATADA poderá solicitar a substituição do item, desde que o produto substituto seja de valor nutricional equivalente e aprovado pela nutricionista responsável.');

  // Cláusula 14
  subtitle('CLÁUSULA DÉCIMA QUARTA – DA FISCALIZAÇÃO');
  body('A fiscalização do presente contrato será exercida por servidor designado pela CONTRATANTE, ao qual competirá acompanhar, fiscalizar e atestar a execução contratual, registrando as ocorrências e adotando as providências necessárias.');

  // Cláusula 15
  subtitle('CLÁUSULA DÉCIMA QUINTA – DAS PENALIDADES');
  body('O descumprimento das cláusulas contratuais sujeitará a CONTRATADA às seguintes penalidades: a) Advertência; b) Multa de até 10% do valor do contrato; c) Suspensão temporária de participação em chamadas públicas por até 2 anos; d) Declaração de inidoneidade.');

  // Cláusula 16
  subtitle('CLÁUSULA DÉCIMA SEXTA – DA RESCISÃO');
  body('O presente contrato poderá ser rescindido: a) Por ato unilateral e escrito da CONTRATANTE; b) De forma amigável, por acordo entre as partes; c) Judicialmente. Constituem motivos para rescisão: o não cumprimento das cláusulas contratuais, a lentidão no cumprimento das entregas, e a falência ou insolvência da CONTRATADA.');

  // Cláusula 17
  subtitle('CLÁUSULA DÉCIMA SÉTIMA – DA DOCUMENTAÇÃO COMPLEMENTAR');
  body('Integram o presente contrato, independentemente de transcrição: a) A Chamada Pública e seus anexos; b) A proposta de venda apresentada pela CONTRATADA; c) O Projeto de Venda de Gêneros Alimentícios da Agricultura Familiar; d) A DAP/CAF dos agricultores participantes.');

  // Cláusula 18
  subtitle('CLÁUSULA DÉCIMA OITAVA – DA LEGISLAÇÃO APLICÁVEL');
  body('O presente contrato rege-se pela Lei nº 11.947/2009, pela Resolução CD/FNDE nº 4/2026, pela Lei nº 8.666/1993 e demais legislação aplicável à matéria.');

  // Cláusula 19
  subtitle('CLÁUSULA DÉCIMA NONA – DOS ADITIVOS');
  body('O presente contrato poderá ser alterado mediante Termo Aditivo, respeitados os limites estabelecidos na legislação vigente, especialmente no que se refere a acréscimos e supressões de até 25% do valor inicial.');

  // Cláusula 20
  subtitle('CLÁUSULA VIGÉSIMA – DA TRANSPARÊNCIA');
  body('As partes comprometem-se a manter a transparência na execução do presente contrato, disponibilizando informações sobre valores, quantidades e entregas realizadas, em cumprimento aos princípios da Administração Pública e à Lei de Acesso à Informação.');

  // Cláusula 21
  subtitle('CLÁUSULA VIGÉSIMA PRIMEIRA – DA PUBLICAÇÃO');
  body('O presente contrato será publicado, em extrato, no Diário Oficial do Município, conforme determina a legislação vigente.');

  // Cláusula 22
  subtitle('CLÁUSULA VIGÉSIMA SEGUNDA – DO FORO');
  body(`Fica eleito o Foro da Comarca de ${mun} para dirimir quaisquer questões oriundas do presente contrato, com renúncia expressa de qualquer outro, por mais privilegiado que seja.`);

  // Cláusula 23
  subtitle('CLÁUSULA VIGÉSIMA TERCEIRA – DAS DISPOSIÇÕES GERAIS');
  body('Os casos omissos serão resolvidos com base na legislação vigente aplicável à matéria, em especial a Lei nº 11.947/2009 e a Resolução CD/FNDE nº 4/2026.');

  // Signatures
  y += 10;
  checkPage(40);
  body(`${mun}, ${dataC}.`);
  y += 15;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  // Left signature
  doc.line(MARGIN_LEFT, y, MARGIN_LEFT + 65, y);
  y += 5;
  doc.text(prefeito, MARGIN_LEFT, y);
  y += 4;
  doc.text('Prefeito(a) Municipal', MARGIN_LEFT, y);
  y += 4;
  doc.text('CONTRATANTE', MARGIN_LEFT, y);

  // Right signature
  const rightX = MARGIN_LEFT + 90;
  doc.line(rightX, y - 13, rightX + 65, y - 13);
  doc.text(repr, rightX, y - 8);
  doc.text(coop, rightX, y - 4);
  doc.text('CONTRATADA', rightX, y);

  y += 15;
  checkPage(20);
  doc.text('TESTEMUNHAS:', MARGIN_LEFT, y);
  y += 10;
  doc.line(MARGIN_LEFT, y, MARGIN_LEFT + 60, y);
  doc.line(MARGIN_LEFT + 90, y, MARGIN_LEFT + 150, y);
  y += 5;
  doc.text('Nome:', MARGIN_LEFT, y);
  doc.text('Nome:', MARGIN_LEFT + 90, y);
  y += 4;
  doc.text('CPF:', MARGIN_LEFT, y);
  doc.text('CPF:', MARGIN_LEFT + 90, y);

  doc.save(`contrato_${nContrato.replace(/\W/g, '_')}.pdf`);
}
