import jsPDF from 'jspdf';
import { formatDateForDisplay } from './dateUtils';

interface CatalogProduct {
  id: string;
  product_type: string;
  member_name: string;
  quantity: number;
  unit: string;
  production_date: string;
  quality_grade: string;
  location: string;
  community_project: string;
  image_url?: string;
  is_organic?: boolean;
}

export const generateCatalogPDF = async (products: CatalogProduct[]) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - (margin * 2);
  let yPosition = margin;

  // Filtrar apenas produtos do ano vigente
  const currentYear = new Date().getFullYear();
  const currentYearProducts = products.filter(product => {
    const productYear = new Date(product.production_date).getFullYear();
    return productYear === currentYear;
  });

  // Se não houver produtos do ano vigente, lançar erro
  if (currentYearProducts.length === 0) {
    throw new Error(`Nenhum produto disponível para o ano ${currentYear}`);
  }

  // Função para adicionar nova página se necessário
  const checkNewPage = (requiredSpace: number) => {
    if (yPosition + requiredSpace > pageHeight - margin) {
      doc.addPage();
      yPosition = margin;
      addHeader();
      return true;
    }
    return false;
  };

  // Função para adicionar cabeçalho
  const addHeader = async () => {
    // Logo da cooperativa
    try {
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Timeout ao carregar logo'));
        }, 5000);
        
        logoImg.onload = () => {
          clearTimeout(timeout);
          resolve();
        };
        logoImg.onerror = (e) => {
          clearTimeout(timeout);
          reject(new Error('Falha ao carregar logo'));
        };
        logoImg.src = '/lovable-uploads/62c600e8-9410-4bac-b20b-4023dba317b7.png';
      });
      
      doc.addImage(logoImg, 'PNG', margin, yPosition, 30, 30);
    } catch (error) {
      console.error('Erro ao carregar logo da cooperativa:', error);
      // Fallback para placeholder
      doc.setFillColor(34, 197, 94);
      doc.rect(margin, yPosition, 30, 30, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(16);
      doc.text('COOP', margin + 15, yPosition + 18, { align: 'center' });
    }
    
    // Título
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('Catálogo de Produtos', margin + 40, yPosition + 15);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Marketplace B2G - Produtos Disponíveis', margin + 40, yPosition + 23);
    doc.text(`Gerado em: ${formatDateForDisplay(new Date().toISOString())}`, margin + 40, yPosition + 28);
    
    yPosition += 40;
    
    // Linha separadora
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, yPosition, pageWidth - margin, yPosition);
    yPosition += 10;
  };

  // Adicionar primeira página com cabeçalho
  await addHeader();

  // Adicionar informações gerais
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(34, 197, 94);
  doc.text(`Produção ${currentYear}`, margin, yPosition);
  yPosition += 6;
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text(`${currentYearProducts.length} produtos disponíveis`, margin, yPosition);
  yPosition += 10;

  // Linha separadora
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 12;

  // Adicionar produtos
  for (let i = 0; i < currentYearProducts.length; i++) {
    const product = currentYearProducts[i];
    const cardHeight = 65;

    checkNewPage(cardHeight + 10);

    // Card do produto
    const cardY = yPosition;
    
    // Borda do card
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.5);
    doc.roundedRect(margin, cardY, contentWidth, cardHeight, 3, 3);

    // Área da imagem
    const imageX = margin + 5;
    const imageY = cardY + 5;
    const maxImageSize = 50;
    
    if (product.image_url) {
      try {
        // Carregar a imagem
        const img = new Image();
        img.crossOrigin = 'anonymous';
        
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Timeout ao carregar imagem do produto'));
          }, 5000);
          
          img.onload = () => {
            clearTimeout(timeout);
            resolve();
          };
          img.onerror = () => {
            clearTimeout(timeout);
            reject(new Error('Falha ao carregar imagem do produto'));
          };
          img.src = product.image_url || '';
        });
        
        // Calcular dimensões mantendo proporção
        const imgWidth = img.width;
        const imgHeight = img.height;
        const aspectRatio = imgWidth / imgHeight;
        
        let finalWidth = maxImageSize;
        let finalHeight = maxImageSize;
        
        if (aspectRatio > 1) {
          // Imagem horizontal
          finalHeight = maxImageSize / aspectRatio;
        } else {
          // Imagem vertical
          finalWidth = maxImageSize * aspectRatio;
        }
        
        // Centralizar a imagem na área disponível
        const offsetX = (maxImageSize - finalWidth) / 2;
        const offsetY = (maxImageSize - finalHeight) / 2;
        
        doc.addImage(img, 'JPEG', imageX + offsetX, imageY + offsetY, finalWidth, finalHeight);
      } catch (error) {
        console.warn(`Erro ao carregar imagem do produto ${product.product_type}:`, error);
        // Se falhar, usar placeholder
        doc.setFillColor(240, 240, 240);
        doc.rect(imageX, imageY, maxImageSize, maxImageSize, 'F');
        doc.setFontSize(8);
        doc.setTextColor(150, 150, 150);
        doc.text('Sem imagem', imageX + maxImageSize / 2, imageY + maxImageSize / 2, { align: 'center' });
      }
    } else {
      // Placeholder se não houver imagem
      doc.setFillColor(240, 240, 240);
      doc.rect(imageX, imageY, maxImageSize, maxImageSize, 'F');
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text('Sem imagem', imageX + maxImageSize / 2, imageY + maxImageSize / 2, { align: 'center' });
    }

    // Informações do produto
    const infoX = imageX + maxImageSize + 10;
    let infoY = cardY + 10;

    // Nome do produto
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    const productName = product.product_type.length > 30 ? product.product_type.substring(0, 30) + '...' : product.product_type;
    doc.text(productName, infoX, infoY);
    infoY += 8;

    // Produtor
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    const memberName = product.member_name.length > 25 ? product.member_name.substring(0, 25) + '...' : product.member_name;
    doc.text(`Produtor: ${memberName}`, infoX, infoY);
    infoY += 6;

    // Localização
    const location = `${product.community_project}, ${product.location}`;
    const locationText = location.length > 35 ? location.substring(0, 35) + '...' : location;
    doc.text(`Local: ${locationText}`, infoX, infoY);
    infoY += 8;

    // Quantidade disponível
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(34, 197, 94);
    doc.text(`${product.quantity} ${product.unit}`, infoX, infoY);
    infoY += 7;

    // Data de produção
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Produção: ${formatDateForDisplay(product.production_date)}`, infoX, infoY);
    infoY += 5;

    // Qualidade
    doc.text(`Qualidade: Grau ${product.quality_grade}`, infoX, infoY);
    
    // Badge orgânico se aplicável
    if (product.is_organic) {
      const badgeX = pageWidth - margin - 25;
      const badgeY = cardY + 8;
      doc.setFillColor(34, 197, 94);
      doc.roundedRect(badgeX, badgeY, 20, 7, 2, 2, 'F');
      doc.setFontSize(7);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.text('ORGÂNICO', badgeX + 10, badgeY + 5, { align: 'center' });
    }

    yPosition += cardHeight + 6;

    // Linha separadora entre produtos (exceto o último)
    if (i < currentYearProducts.length - 1) {
      doc.setDrawColor(230, 230, 230);
      doc.setLineWidth(0.2);
      doc.line(margin + 10, yPosition, pageWidth - margin - 10, yPosition);
      yPosition += 6;
    }
  }

  // Rodapé na última página
  yPosition = pageHeight - 20;
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text('Marketplace B2G - Cooperativa', pageWidth / 2, yPosition, { align: 'center' });
  doc.text('Para mais informações, entre em contato com a cooperativa', pageWidth / 2, yPosition + 5, { align: 'center' });

  // Adicionar números de página
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  // Salvar o PDF
  const fileName = `catalogo-marketplace-${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(fileName);
};
