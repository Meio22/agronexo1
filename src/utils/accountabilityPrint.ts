import jsPDF from 'jspdf';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

interface Attachment {
  id: string;
  file_name: string;
  file_type: string | null;
  file_path: string;
}

interface Inflow {
  id: string;
  receipt_date: string;
  origin: string;
  description: string;
  amount: number;
  payment_method: string;
  revenue_types: { name: string } | null;
  attachments: Attachment[];
}

interface Outflow {
  id: string;
  payment_date: string;
  destination: string;
  beneficiary: string;
  description: string;
  amount: number;
  payment_method: string;
  expense_types: { name: string } | null;
  attachments: Attachment[];
}

interface AccountabilityReportData {
  projectName: string;
  bankAccountName?: string;
  periodStart: Date;
  periodEnd: Date;
  inflows: Inflow[];
  outflows: Outflow[];
  totalInflows: number;
  totalOutflows: number;
  balance: number;
  totalAttachments: number;
}

export const generateAccountabilityPDF = async (data: AccountabilityReportData) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - (margin * 2);
  let yPosition = margin;

  const formatCurrency = (value: number) => {
    return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (dateStr: string) => {
    return format(new Date(dateStr), 'dd/MM/yyyy', { locale: ptBR });
  };

  // Check if new page is needed
  const checkNewPage = (requiredSpace: number) => {
    if (yPosition + requiredSpace > pageHeight - 25) {
      doc.addPage();
      yPosition = margin;
      return true;
    }
    return false;
  };

  // Add header with logo
  const addHeader = async () => {
    try {
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timeout')), 5000);
        logoImg.onload = () => { clearTimeout(timeout); resolve(); };
        logoImg.onerror = () => { clearTimeout(timeout); reject(new Error('Failed')); };
        logoImg.src = '/lovable-uploads/62c600e8-9410-4bac-b20b-4023dba317b7.png';
      });
      
      doc.addImage(logoImg, 'PNG', margin, yPosition, 25, 25);
    } catch (error) {
      doc.setFillColor(34, 197, 94);
      doc.rect(margin, yPosition, 25, 25, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.text('COOP', margin + 12.5, yPosition + 15, { align: 'center' });
    }
    
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Prestação de Contas', margin + 32, yPosition + 10);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Projeto: ${data.projectName}`, margin + 32, yPosition + 18);
    let headerY = yPosition + 24;
    if (data.bankAccountName) {
      doc.text(`Conta Bancária: ${data.bankAccountName}`, margin + 32, headerY);
      headerY += 6;
    }
    doc.text(`Período: ${format(data.periodStart, 'dd/MM/yyyy')} a ${format(data.periodEnd, 'dd/MM/yyyy')}`, margin + 32, headerY);
    
    yPosition += 35;
    
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, yPosition, pageWidth - margin, yPosition);
    yPosition += 10;
  };

  await addHeader();

  // Summary section
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 0, 0);
  doc.text('Resumo Executivo', margin, yPosition);
  yPosition += 10;

  // Summary cards
  const cardWidth = (contentWidth - 10) / 3;
  const cardHeight = 25;
  
  // Total Receitas
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(margin, yPosition, cardWidth, cardHeight, 3, 3, 'F');
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text('Total de Receitas', margin + 5, yPosition + 8);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(22, 163, 74);
  doc.text(formatCurrency(data.totalInflows), margin + 5, yPosition + 18);

  // Total Despesas
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(margin + cardWidth + 5, yPosition, cardWidth, cardHeight, 3, 3, 'F');
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text('Total de Despesas', margin + cardWidth + 10, yPosition + 8);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(220, 38, 38);
  doc.text(formatCurrency(data.totalOutflows), margin + cardWidth + 10, yPosition + 18);

  // Saldo
  const balanceColor = data.balance >= 0 ? [22, 163, 74] : [220, 38, 38];
  const balanceBg = data.balance >= 0 ? [240, 253, 244] : [254, 242, 242];
  doc.setFillColor(balanceBg[0], balanceBg[1], balanceBg[2]);
  doc.roundedRect(margin + (cardWidth + 5) * 2, yPosition, cardWidth, cardHeight, 3, 3, 'F');
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text('Saldo do Período', margin + (cardWidth + 5) * 2 + 5, yPosition + 8);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(balanceColor[0], balanceColor[1], balanceColor[2]);
  doc.text(formatCurrency(data.balance), margin + (cardWidth + 5) * 2 + 5, yPosition + 18);

  yPosition += cardHeight + 8;

  // Attachments count
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text(`Total de comprovantes anexados: ${data.totalAttachments}`, margin, yPosition);
  yPosition += 15;

  // Inflows section
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 10;

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(22, 163, 74);
  doc.text('Receitas', margin, yPosition);
  yPosition += 8;

  if (data.inflows.length === 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(150, 150, 150);
    doc.text('Nenhuma receita registrada no período.', margin, yPosition);
    yPosition += 10;
  } else {
    // Table header
    const colWidths = [22, 35, 55, 35, 28];
    const headers = ['Data', 'Origem', 'Descrição', 'Categoria', 'Valor'];
    
    doc.setFillColor(240, 240, 240);
    doc.rect(margin, yPosition, contentWidth, 8, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    
    let xPos = margin + 2;
    headers.forEach((header, i) => {
      doc.text(header, xPos, yPosition + 5.5);
      xPos += colWidths[i];
    });
    yPosition += 10;

    // Table rows
    data.inflows.forEach((inflow, index) => {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');

      const descLines = doc.splitTextToSize(inflow.description || '-', colWidths[2] - 2);
      const category = inflow.revenue_types?.name || '-';
      const catLines = doc.splitTextToSize(category, colWidths[3] - 2);
      const lineHeight = 4;
      const rowHeight = Math.max(8, Math.max(descLines.length, catLines.length) * lineHeight + 4);

      checkNewPage(rowHeight + 2);

      const rowY = yPosition;
      if (index % 2 === 0) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, rowY, contentWidth, rowHeight, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(60, 60, 60);
      
      xPos = margin + 2;
      doc.text(formatDate(inflow.receipt_date), xPos, rowY + 5.5);
      xPos += colWidths[0];
      
      const originLines = doc.splitTextToSize(inflow.origin || '-', colWidths[1] - 2);
      doc.text(originLines, xPos, rowY + 5.5);
      xPos += colWidths[1];
      
      doc.text(descLines, xPos, rowY + 5.5);
      xPos += colWidths[2];
      
      doc.text(catLines, xPos, rowY + 5.5);
      xPos += colWidths[3];
      
      doc.setTextColor(22, 163, 74);
      doc.text(formatCurrency(inflow.amount), xPos, rowY + 5.5);
      
      yPosition += rowHeight;
    });
  }

  yPosition += 10;
  checkNewPage(30);

  // Outflows section
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 10;

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(220, 38, 38);
  doc.text('Despesas', margin, yPosition);
  yPosition += 8;

  if (data.outflows.length === 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(150, 150, 150);
    doc.text('Nenhuma despesa registrada no período.', margin, yPosition);
    yPosition += 10;
  } else {
    // Table header
    const colWidths = [22, 35, 55, 35, 28];
    const headers = ['Data', 'Destino', 'Descrição', 'Categoria', 'Valor'];
    
    doc.setFillColor(240, 240, 240);
    doc.rect(margin, yPosition, contentWidth, 8, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    
    let xPos = margin + 2;
    headers.forEach((header, i) => {
      doc.text(header, xPos, yPosition + 5.5);
      xPos += colWidths[i];
    });
    yPosition += 10;

    // Table rows
    data.outflows.forEach((outflow, index) => {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');

      const descLines = doc.splitTextToSize(outflow.description || '-', colWidths[2] - 2);
      const category = outflow.expense_types?.name || '-';
      const catLines = doc.splitTextToSize(category, colWidths[3] - 2);
      const lineHeight = 4;
      const rowHeight = Math.max(8, Math.max(descLines.length, catLines.length) * lineHeight + 4);

      checkNewPage(rowHeight + 2);

      const rowY = yPosition;
      if (index % 2 === 0) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, rowY, contentWidth, rowHeight, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(60, 60, 60);
      
      xPos = margin + 2;
      doc.text(formatDate(outflow.payment_date), xPos, rowY + 5.5);
      xPos += colWidths[0];
      
      const destLines = doc.splitTextToSize(outflow.destination || '-', colWidths[1] - 2);
      doc.text(destLines, xPos, rowY + 5.5);
      xPos += colWidths[1];
      
      doc.text(descLines, xPos, rowY + 5.5);
      xPos += colWidths[2];
      
      doc.text(catLines, xPos, rowY + 5.5);
      xPos += colWidths[3];
      
      doc.setTextColor(220, 38, 38);
      doc.text(formatCurrency(outflow.amount), xPos, rowY + 5.5);
      
      yPosition += rowHeight;
    });
  }

  // Signature section
  yPosition += 15;
  checkNewPage(50);

  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 15;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 0, 0);
  doc.text('Assinaturas', margin, yPosition);
  yPosition += 15;

  // Signature lines
  const sigWidth = (contentWidth - 20) / 2;
  
  doc.setDrawColor(150, 150, 150);
  doc.line(margin, yPosition, margin + sigWidth, yPosition);
  doc.line(margin + sigWidth + 20, yPosition, margin + sigWidth * 2 + 20, yPosition);
  
  yPosition += 5;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text('Responsável Financeiro', margin + sigWidth / 2, yPosition, { align: 'center' });
  doc.text('Presidente/Diretor', margin + sigWidth + 20 + sigWidth / 2, yPosition, { align: 'center' });

  // Footer with generation date
  yPosition = pageHeight - 15;
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text(`Relatório gerado em: ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`, margin, yPosition);

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  // Append attachments as additional pages
  const allAttachments: { attachment: Attachment; description: string; type: 'Receita' | 'Despesa' }[] = [];
  
  data.inflows.forEach(inflow => {
    inflow.attachments.forEach(att => {
      allAttachments.push({ attachment: att, description: inflow.description, type: 'Receita' });
    });
  });
  
  data.outflows.forEach(outflow => {
    outflow.attachments.forEach(att => {
      allAttachments.push({ attachment: att, description: outflow.description, type: 'Despesa' });
    });
  });

  if (allAttachments.length > 0) {
    // Attachments cover page
    doc.addPage();
    yPosition = margin;
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('Comprovantes Anexados', pageWidth / 2, yPosition + 10, { align: 'center' });
    yPosition += 20;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Total de comprovantes: ${allAttachments.length}`, pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 15;

    for (let i = 0; i < allAttachments.length; i++) {
      const { attachment, description, type } = allAttachments[i];
      const isImage = /\.(jpe?g|png|webp|gif|bmp)$/i.test(attachment.file_name) || 
        (attachment.file_type && /^image\//i.test(attachment.file_type));

      doc.addPage();
      yPosition = margin;

      // Attachment header
      doc.setFillColor(240, 240, 240);
      doc.rect(margin, yPosition, contentWidth, 20, 'F');
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(`Comprovante ${i + 1} de ${allAttachments.length}`, margin + 5, yPosition + 7);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 80, 80);
      const typeColor = type === 'Receita' ? [22, 163, 74] : [220, 38, 38];
      doc.setTextColor(typeColor[0], typeColor[1], typeColor[2]);
      doc.text(`[${type}]`, margin + 5, yPosition + 14);
      doc.setTextColor(80, 80, 80);
      const descTrunc = description.length > 60 ? description.substring(0, 60) + '...' : description;
      doc.text(` ${descTrunc}`, margin + 5 + doc.getTextWidth(`[${type}] `), yPosition + 14);
      yPosition += 25;

      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(`Arquivo: ${attachment.file_name}`, margin, yPosition);
      yPosition += 10;

      if (isImage && attachment.file_path) {
        try {
          const { data: signed } = await supabase.storage.from('cashflow-attachments').createSignedUrl(attachment.file_path, 600);
          const urlData = { publicUrl: signed?.signedUrl || '' };

          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Timeout')), 10000);
            img.onload = () => { clearTimeout(timeout); resolve(); };
            img.onerror = () => { clearTimeout(timeout); reject(new Error('Failed to load')); };
            img.src = urlData.publicUrl;
          });

          const maxWidth = contentWidth;
          const maxHeight = pageHeight - yPosition - 20;
          let imgWidth = img.naturalWidth;
          let imgHeight = img.naturalHeight;

          // Scale to fit
          const scaleW = maxWidth / imgWidth;
          const scaleH = maxHeight / imgHeight;
          const scale = Math.min(scaleW, scaleH, 1);
          imgWidth *= scale;
          imgHeight *= scale;

          // Center horizontally
          const imgX = margin + (contentWidth - imgWidth) / 2;
          doc.addImage(img, 'JPEG', imgX, yPosition, imgWidth, imgHeight);
        } catch (error) {
          doc.setFontSize(10);
          doc.setTextColor(200, 50, 50);
          doc.text('Não foi possível carregar a imagem do comprovante.', margin, yPosition + 10);
        }
      } else {
        const isPdf = /\.pdf$/i.test(attachment.file_name) || 
          (attachment.file_type && /^application\/pdf$/i.test(attachment.file_type));

        if (isPdf && attachment.file_path) {
          try {
            const { data: signed } = await supabase.storage.from('cashflow-attachments').createSignedUrl(attachment.file_path, 600);
            const urlData = { publicUrl: signed?.signedUrl || '' };

            const response = await fetch(urlData.publicUrl);
            const arrayBuffer = await response.arrayBuffer();
            const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const numPages = pdfDoc.numPages;

            for (let p = 1; p <= numPages; p++) {
              if (p > 1) {
                doc.addPage();
                yPosition = margin;
                // Re-add attachment header for subsequent pages
                doc.setFillColor(240, 240, 240);
                doc.rect(margin, yPosition, contentWidth, 15, 'F');
                doc.setFontSize(9);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(0, 0, 0);
                doc.text(`Comprovante ${i + 1} - Página ${p} de ${numPages}`, margin + 5, yPosition + 10);
                yPosition += 20;
              }

              const page = await pdfDoc.getPage(p);
              const viewport = page.getViewport({ scale: 2 });
              const canvas = document.createElement('canvas');
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              const ctx = canvas.getContext('2d')!;
              await page.render({ canvasContext: ctx, viewport }).promise;

              const imgData = canvas.toDataURL('image/jpeg', 0.85);
              const maxWidth = contentWidth;
              const maxHeight = pageHeight - yPosition - 20;
              let imgWidth = viewport.width;
              let imgHeight = viewport.height;
              const scaleW = maxWidth / imgWidth;
              const scaleH = maxHeight / imgHeight;
              const scale = Math.min(scaleW, scaleH, 1);
              imgWidth *= scale;
              imgHeight *= scale;
              const imgX = margin + (contentWidth - imgWidth) / 2;
              doc.addImage(imgData, 'JPEG', imgX, yPosition, imgWidth, imgHeight);
            }
          } catch (error) {
            doc.setFontSize(10);
            doc.setTextColor(200, 50, 50);
            doc.text('Não foi possível renderizar o PDF do comprovante.', margin, yPosition + 10);
          }
        } else {
          // Non-image, non-PDF file reference
          doc.setFontSize(11);
          doc.setTextColor(60, 60, 60);
          doc.text('Este comprovante é um arquivo não visualizável.', margin, yPosition + 10);
          doc.text(`Tipo: ${attachment.file_type || 'Desconhecido'}`, margin, yPosition + 20);
          doc.text('O arquivo deve ser consultado diretamente no sistema.', margin, yPosition + 30);
        }
      }
    }
  }

  // Update page numbers after adding attachment pages
  const finalTotalPages = doc.getNumberOfPages();
  for (let i = 1; i <= finalTotalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    // Clear old page number area
    doc.setFillColor(255, 255, 255);
    doc.rect(pageWidth - margin - 40, pageHeight - 14, 40, 10, 'F');
    doc.text(`Página ${i} de ${finalTotalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  // Save PDF
  const fileName = `prestacao-contas-${data.projectName.replace(/\s+/g, '-').toLowerCase()}-${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  doc.save(fileName);
};
