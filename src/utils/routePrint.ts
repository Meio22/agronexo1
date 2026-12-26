import jsPDF from 'jspdf';
import { formatDateBR, formatDateTimeBR } from './dateUtils';

interface RouteProduction {
  id: string;
  delivery_order: number;
  validated_quantity?: number;
  original_quantity?: number;
  validation_status?: 'pending' | 'validated' | 'discrepancy';
  validation_notes?: string;
  member_production: {
    id: string;
    product_type: string;
    quantity: number;
    unit: string;
    production_date: string;
    quality_grade?: string;
    notes?: string;
    member: {
      id: string;
      name: string;
      phone?: string;
      whatsapp?: string;
      address?: string;
      street?: string;
      number?: string;
      neighborhood?: string;
      city?: string;
      state?: string;
      zip_code?: string;
      communities?: {
        name: string;
      };
    };
  };
}

interface RouteData {
  id: string;
  route_name: string;
  route_date: string;
  status: string;
  notes?: string;
  drivers?: {
    name: string;
    phone?: string;
    license_number?: string;
  };
  vehicles?: {
    plate: string;
    model: string;
    brand?: string;
  };
  route_productions?: RouteProduction[];
}

export const generateRoutePDF = (route: RouteData) => {
  const doc = new jsPDF();
  let yPosition = 20;

  // Configurações de fonte
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  
  // Título
  doc.text('ROTA DE ENTREGA', 105, yPosition, { align: 'center' });
  yPosition += 15;

  // Informações básicas da rota
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORMAÇÕES DA ROTA', 20, yPosition);
  yPosition += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Nome da Rota: ${route.route_name}`, 20, yPosition);
  yPosition += 6;
  doc.text(`Data da Rota: ${formatDateBR(route.route_date)}`, 20, yPosition);
  yPosition += 6;
  doc.text(`Status: ${getStatusLabel(route.status)}`, 20, yPosition);
  yPosition += 6;

  if (route.drivers) {
    doc.text(`Motorista: ${route.drivers.name}`, 20, yPosition);
    if (route.drivers.phone) {
      doc.text(` - Telefone: ${route.drivers.phone}`, 80, yPosition);
    }
    yPosition += 6;
  }

  if (route.vehicles) {
    doc.text(`Veículo: ${route.vehicles.plate} (${route.vehicles.brand || ''} ${route.vehicles.model})`, 20, yPosition);
    yPosition += 6;
  }

  if (route.notes) {
    doc.text(`Observações: ${route.notes}`, 20, yPosition);
    yPosition += 6;
  }

  yPosition += 10;

  if (route.route_productions && route.route_productions.length > 0) {
    // Título da seção de produções
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('PRODUÇÕES E COLETAS', 20, yPosition);
    yPosition += 10;

    // Cabeçalho da tabela
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Ordem', 20, yPosition);
    doc.text('Produtor', 35, yPosition);
    doc.text('Endereço', 75, yPosition);
    doc.text('Produto', 105, yPosition);
    doc.text('Qtd Original', 135, yPosition);
    doc.text('Qtd Validada', 155, yPosition);
    doc.text('Status', 175, yPosition);
    yPosition += 6;

    // Linha separadora
    doc.line(20, yPosition, 190, yPosition);
    yPosition += 4;

    // Dados das produções ordenadas por delivery_order
    const sortedProductions = route.route_productions.sort((a, b) => a.delivery_order - b.delivery_order);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    
    sortedProductions.forEach((production, index) => {
      // Verificar se precisa de nova página
      if (yPosition > 270) {
        doc.addPage();
        yPosition = 20;
        
        // Repetir cabeçalho na nova página
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text('Ordem', 20, yPosition);
        doc.text('Produtor', 35, yPosition);
        doc.text('Endereço', 75, yPosition);
        doc.text('Produto', 105, yPosition);
        doc.text('Qtd Original', 135, yPosition);
        doc.text('Qtd Validada', 155, yPosition);
        doc.text('Status', 175, yPosition);
        yPosition += 6;
        doc.line(20, yPosition, 190, yPosition);
        yPosition += 4;
        doc.setFont('helvetica', 'normal');
      }

      const member = production.member_production.member;
      const originalQty = production.original_quantity || production.member_production.quantity;
      const validatedQty = production.validated_quantity || '-';
      const status = getValidationStatusLabel(production.validation_status || 'pending');

      // Dados principais da linha
      doc.text(`${production.delivery_order}º`, 20, yPosition);
      doc.text(truncateText(member.name, 15), 35, yPosition);
      
      // Endereço completo
      const fullAddress = getFullAddress(member);
      doc.text(truncateText(fullAddress, 12), 75, yPosition);
      
      doc.text(truncateText(production.member_production.product_type, 12), 105, yPosition);
      doc.text(`${originalQty} ${production.member_production.unit}`, 135, yPosition);
      doc.text(`${validatedQty}${validatedQty !== '-' ? ' ' + production.member_production.unit : ''}`, 155, yPosition);
      doc.text(status, 175, yPosition);
      yPosition += 5;

      // Informações detalhadas do produtor (segunda linha)
      doc.setFontSize(7);
      doc.setTextColor(100, 100, 100);
      
      let contactInfo = '';
      if (member.phone || member.whatsapp) {
        contactInfo = `Tel: ${member.phone || member.whatsapp}`;
      }
      
      // Endereço detalhado na segunda linha se necessário
      if (fullAddress.length > 12) {
        doc.text(`End: ${truncateText(fullAddress, 40)}`, 35, yPosition);
        yPosition += 4;
      }
      
      if (contactInfo) {
        doc.text(contactInfo, 35, yPosition);
        yPosition += 4;
      }

      // Data de produção
      doc.text(`Produção: ${formatDateBR(production.member_production.production_date)}`, 105, yPosition);
      yPosition += 4;

      // Observações da validação
      if (production.validation_notes) {
        doc.text(`Obs: ${truncateText(production.validation_notes, 50)}`, 35, yPosition);
        yPosition += 4;
      }

      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      yPosition += 3;
    });

    // Resumo da rota
    yPosition += 10;
    if (yPosition > 250) {
      doc.addPage();
      yPosition = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('RESUMO DA ROTA', 20, yPosition);
    yPosition += 8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    
    const totalProductions = route.route_productions.length;
    const validatedProductions = route.route_productions.filter(p => p.validation_status === 'validated').length;
    const pendingProductions = route.route_productions.filter(p => p.validation_status === 'pending').length;
    const discrepancyProductions = route.route_productions.filter(p => p.validation_status === 'discrepancy').length;

    doc.text(`Total de Produções: ${totalProductions}`, 20, yPosition);
    yPosition += 6;
    doc.text(`Validadas: ${validatedProductions}`, 20, yPosition);
    yPosition += 6;
    doc.text(`Pendentes: ${pendingProductions}`, 20, yPosition);
    yPosition += 6;
    doc.text(`Com Discrepância: ${discrepancyProductions}`, 20, yPosition);
    yPosition += 10;

    // Assinaturas
    doc.text('_________________________', 20, yPosition + 20);
    doc.text('Assinatura do Motorista', 20, yPosition + 30);
    
    doc.text('_________________________', 120, yPosition + 20);
    doc.text('Assinatura do Responsável', 120, yPosition + 30);
  }

  // Rodapé
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`Página ${i} de ${pageCount}`, 105, 290, { align: 'center' });
    doc.text(`Gerado em: ${formatDateTimeBR(new Date())}`, 20, 290);
  }

  // Salvar o PDF
  doc.save(`rota-${route.route_name.replace(/\s+/g, '-').toLowerCase()}-${formatDateBR(route.route_date, 'dd-MM-yyyy')}.pdf`);
};

// Funções auxiliares
const getStatusLabel = (status: string): string => {
  const statusMap: { [key: string]: string } = {
    'planned': 'Planejada',
    'in_progress': 'Em Andamento',
    'completed': 'Concluída',
    'cancelled': 'Cancelada'
  };
  return statusMap[status] || status;
};

const getValidationStatusLabel = (status: string): string => {
  const statusMap: { [key: string]: string } = {
    'pending': 'Pendente',
    'validated': 'Validado',
    'discrepancy': 'Discrepância'
  };
  return statusMap[status] || status;
};

const truncateText = (text: string, maxLength: number): string => {
  return text.length > maxLength ? text.substring(0, maxLength - 3) + '...' : text;
};

/**
 * Monta o endereço completo do membro
 */
const getFullAddress = (member: any): string => {
  const addressParts = [];
  
  if (member.street) {
    let streetAddress = member.street;
    if (member.number) {
      streetAddress += `, ${member.number}`;
    }
    addressParts.push(streetAddress);
  }
  
  if (member.neighborhood) {
    addressParts.push(member.neighborhood);
  }
  
  if (member.communities?.name) {
    addressParts.push(member.communities.name);
  }
  
  if (member.city) {
    addressParts.push(member.city);
  }
  
  if (member.state) {
    addressParts.push(member.state);
  }
  
  return addressParts.join(', ') || 'Endereço não informado';
};