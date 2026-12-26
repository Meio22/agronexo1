import jsPDF from 'jspdf';
import { IdCardSettings, IdCardLogoPosition } from '@/hooks/useIdCardSettings';
import { formatDateForDisplay } from '@/utils/dateUtils';
import { formatCPF, formatCafDap, formatRegistration } from '@/utils/documentFormat';

export interface IdCardPerson {
  name: string;
  cpf?: string;
  role: string;          // Cooperado(a), Cônjuge, Dependente
  roleLabel: string;     // label sob o nome
  relationship?: string;
  registrationNumber?: number;
  birthDate?: string;
  registrationDate?: string;
  cafNumber?: string;
  photoUrl?: string;
  signatureUrl?: string;
}

export interface OrgInfo {
  name: string;
  cnpj?: string;
  address?: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  logoUrl?: string | null;
}

interface BuildOpts {
  people: IdCardPerson[];
  settings: IdCardSettings;
  org: OrgInfo;
  logoBase64: string | null;
  loadImageAsBase64: (url: string) => Promise<string | null>;
  fileName?: string;
}

// Card dimensions (real-world): 85.6mm x 54mm
const CARD_W = 85.6;
const CARD_H = 54;

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const drawLogoBlock = async (
  pdf: jsPDF,
  position: IdCardLogoPosition,
  logoBase64: string | null,
  _coopName: string,
  _textColor: [number, number, number],
) => {
  const logoSize = 8; // mm
  const padding = 2.5;

  let x: number, y: number;
  switch (position) {
    case 'top_left': x = padding; y = padding; break;
    case 'top_right': x = CARD_W - padding - logoSize; y = padding; break;
    case 'bottom_left': x = padding; y = CARD_H - padding - logoSize; break;
    case 'bottom_right':
    default: x = CARD_W - padding - logoSize; y = CARD_H - padding - logoSize; break;
  }

  if (logoBase64) {
    try { pdf.addImage(logoBase64, 'PNG', x, y, logoSize, logoSize); } catch { /* ignore */ }
  }
};

const drawPhoto = async (
  pdf: jsPDF, x: number, y: number, size: number,
  person: IdCardPerson, primary: [number, number, number], lightBg: [number, number, number],
  loadImageAsBase64: (url: string) => Promise<string | null>,
) => {
  let loaded = false;
  if (person.photoUrl) {
    try {
      const b64 = await loadImageAsBase64(person.photoUrl);
      if (b64) {
        pdf.setDrawColor(primary[0], primary[1], primary[2]);
        pdf.setLineWidth(0.2);
        pdf.roundedRect(x, y, size, size, 1, 1, 'S');
        pdf.addImage(b64, 'JPEG', x + 0.2, y + 0.2, size - 0.4, size - 0.4);
        loaded = true;
      }
    } catch { /* ignore */ }
  }
  if (!loaded) {
    pdf.setDrawColor(primary[0], primary[1], primary[2]);
    pdf.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
    pdf.setLineWidth(0.2);
    pdf.roundedRect(x, y, size, size, 1, 1, 'FD');
    const initials = person.name.split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
    pdf.setTextColor(primary[0], primary[1], primary[2]);
    pdf.setFontSize(size * 1.4);
    pdf.setFont('helvetica', 'bold');
    pdf.text(initials, x + size / 2, y + size / 2 + size * 0.18, { align: 'center' });
  }
};

// ===== LAYOUT: CLASSIC =====
async function renderClassicFront(
  pdf: jsPDF, person: IdCardPerson, s: IdCardSettings, org: OrgInfo, logoBase64: string | null,
  loadImg: (url: string) => Promise<string | null>,
) {
  const P = hexToRgb(s.color_primary), SEC = hexToRgb(s.color_secondary);
  const LBG = hexToRgb(s.color_light_bg), LBL = hexToRgb(s.color_label);
  const ON_P = hexToRgb(s.color_text_on_primary), ON_W = hexToRgb(s.color_text_on_white);

  const topH = CARD_H * 0.62;
  pdf.setFillColor(P[0], P[1], P[2]);
  pdf.roundedRect(0, 0, CARD_W, topH, 1.5, 1.5, 'F');
  pdf.rect(0, topH - 2, CARD_W, 2, 'F');

  pdf.setFillColor(SEC[0], SEC[1], SEC[2]);
  pdf.rect(0, topH, CARD_W, 0.8, 'F');

  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, topH + 0.8, CARD_W, CARD_H - topH - 0.8, 'F');

  // Badge role
  pdf.setFontSize(5);
  pdf.setFont('helvetica', 'bold');
  const roleText = person.role.toUpperCase();
  const rW = pdf.getTextWidth(roleText) + 3;
  pdf.setFillColor(SEC[0], SEC[1], SEC[2]);
  pdf.roundedRect(CARD_W - rW - 2, 2, rW, 3.2, 1, 1, 'F');
  pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
  pdf.text(roleText, CARD_W - rW / 2 - 2, 4.3, { align: 'center' });

  // CAF top-left
  if (person.cafNumber) {
    pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
    pdf.setFontSize(4.5);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Nº CAF: ${formatCafDap(person.cafNumber)}`, 2.5, 4.3);
  }

  // Name
  pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
  pdf.setFont('helvetica', 'bold');
  const fullName = person.name.toUpperCase();
  const maxW = CARD_W - 5;
  let fs = 9;
  pdf.setFontSize(fs);
  let lines = pdf.splitTextToSize(fullName, maxW);
  if (lines.length > 2) { fs = 7; pdf.setFontSize(fs); lines = pdf.splitTextToSize(fullName, maxW); }
  if (lines.length > 2) { fs = 6; pdf.setFontSize(fs); lines = pdf.splitTextToSize(fullName, maxW); }
  const nameY = 11;
  lines.slice(0, 3).forEach((l: string, i: number) => pdf.text(l, 2.5, nameY + i * (fs * 0.38)));
  const nameBottom = nameY + (Math.min(lines.length, 3) - 1) * (fs * 0.38);

  pdf.setFontSize(4);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(LBL[0], LBL[1], LBL[2]);
  pdf.text(person.roleLabel, 2.5, nameBottom + 2);

  // Fields
  const drawField = (label: string, value: string, fx: number, fy: number) => {
    pdf.setFontSize(3.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(LBL[0], LBL[1], LBL[2]);
    pdf.text(label, fx, fy);
    pdf.setFontSize(5.5);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
    pdf.text(value || '-', fx, fy + 2.6);
  };
  let fy = nameBottom + 5;
  drawField('Nº de matrícula', formatRegistration(person.registrationNumber) || '-', 2.5, fy);
  drawField('CPF', formatCPF(person.cpf) || '-', CARD_W / 2 + 1, fy);
  fy += 5.5;
  drawField('Data de nascimento', person.birthDate ? formatDateForDisplay(person.birthDate) : '-', 2.5, fy);
  if (person.registrationDate) {
    drawField('Cooperado desde', formatDateForDisplay(person.registrationDate), CARD_W / 2 + 1, fy);
  } else if (person.relationship) {
    drawField('Parentesco', person.relationship, CARD_W / 2 + 1, fy);
  }

  // Bottom white area: photo + dates
  const bottomY = topH + 1.5;
  const photoSize = 11;
  await drawPhoto(pdf, 3, bottomY + 1, photoSize, person, P, LBG, loadImg);

  pdf.setTextColor(120, 120, 120);
  pdf.setFontSize(4);
  pdf.setFont('helvetica', 'normal');
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const validDate = new Date(Date.now() + s.validity_months * 30 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR');
  pdf.text(`Emissão: ${issueDate}`, 3 + photoSize + 2, bottomY + 4);
  pdf.text(`Validade: ${validDate}`, 3 + photoSize + 2, bottomY + 7);

  await drawLogoBlock(pdf, s.logo_position, logoBase64, org.name, ON_W);

  if (s.show_barcode) {
    pdf.setDrawColor(P[0], P[1], P[2]);
    const barY = CARD_H - 2.5;
    for (let i = 0; i < 50; i++) {
      const bx = 3 + i * 1.2;
      if (bx > CARD_W - 3) break;
      const bw = Math.random() > 0.5 ? 0.5 : 0.25;
      pdf.setLineWidth(bw);
      pdf.line(bx, barY, bx, barY + 1.2);
    }
  }
}

// ===== LAYOUT: MODERN =====
async function renderModernFront(
  pdf: jsPDF, person: IdCardPerson, s: IdCardSettings, org: OrgInfo, logoBase64: string | null,
  loadImg: (url: string) => Promise<string | null>,
) {
  const P = hexToRgb(s.color_primary), SEC = hexToRgb(s.color_secondary);
  const LBG = hexToRgb(s.color_light_bg), LBL = hexToRgb(s.color_label);
  const ON_P = hexToRgb(s.color_text_on_primary);

  pdf.setFillColor(P[0], P[1], P[2]);
  pdf.rect(0, 0, CARD_W, CARD_H, 'F');

  const stripeW = CARD_W * 0.38;
  pdf.setFillColor(SEC[0], SEC[1], SEC[2]);
  pdf.rect(0, 0, stripeW, CARD_H, 'F');

  const photoSize = stripeW * 0.7;
  const photoX = (stripeW - photoSize) / 2;
  await drawPhoto(pdf, photoX, 8, photoSize, person, P, LBG, loadImg);

  pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
  pdf.setFontSize(5);
  pdf.setFont('helvetica', 'bold');
  pdf.text(person.role.toUpperCase(), stripeW / 2, 8 + photoSize + 4, { align: 'center' });

  // Right side info
  const rx = stripeW + 3;
  let ry = 8;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
  const nameLines = pdf.splitTextToSize(person.name.toUpperCase(), CARD_W - rx - 2);
  nameLines.slice(0, 2).forEach((l: string, i: number) => pdf.text(l, rx, ry + i * 3.5));
  ry += nameLines.slice(0, 2).length * 3.5 + 2;

  const drawField = (label: string, value: string) => {
    pdf.setFontSize(3.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(LBL[0], LBL[1], LBL[2]);
    pdf.text(label, rx, ry);
    pdf.setFontSize(5.5);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
    pdf.text(value || '-', rx, ry + 2.6);
    ry += 5.5;
  };
  drawField('Matrícula', formatRegistration(person.registrationNumber) || '-');
  drawField('CPF', formatCPF(person.cpf) || '-');
  if (person.cafNumber) drawField('CAF/DAP', formatCafDap(person.cafNumber));
  drawField('Nascimento', person.birthDate ? formatDateForDisplay(person.birthDate) : '-');
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const validDate = new Date(Date.now() + s.validity_months * 30 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR');
  drawField('Validade', validDate);

  await drawLogoBlock(pdf, s.logo_position, logoBase64, org.name, ON_P);
}

// ===== LAYOUT: MINIMAL =====
async function renderMinimalFront(
  pdf: jsPDF, person: IdCardPerson, s: IdCardSettings, org: OrgInfo, logoBase64: string | null,
  loadImg: (url: string) => Promise<string | null>,
) {
  const P = hexToRgb(s.color_primary), SEC = hexToRgb(s.color_secondary);
  const LBG = hexToRgb(s.color_light_bg);
  const ON_W = hexToRgb(s.color_text_on_white);

  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, CARD_W, CARD_H, 'F');
  pdf.setFillColor(P[0], P[1], P[2]);
  pdf.rect(0, 0, CARD_W, 2, 'F');

  pdf.setFontSize(5);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(SEC[0], SEC[1], SEC[2]);
  pdf.text(person.role.toUpperCase(), 3, 6);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(ON_W[0], ON_W[1], ON_W[2]);
  const nameLines = pdf.splitTextToSize(person.name.toUpperCase(), CARD_W - 6);
  nameLines.slice(0, 2).forEach((l: string, i: number) => pdf.text(l, 3, 10 + i * 4));
  let y = 10 + Math.min(nameLines.length, 2) * 4;

  pdf.setDrawColor(P[0], P[1], P[2]);
  pdf.setLineWidth(0.15);
  pdf.line(3, y + 1, CARD_W * 0.4, y + 1);
  y += 4;

  const photoSize = 12;
  await drawPhoto(pdf, CARD_W - photoSize - 3, 6, photoSize, person, P, LBG, loadImg);

  const drawField = (label: string, value: string, fx: number, fy: number) => {
    pdf.setFontSize(3.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(SEC[0], SEC[1], SEC[2]);
    pdf.text(label, fx, fy);
    pdf.setFontSize(5.5);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(ON_W[0], ON_W[1], ON_W[2]);
    pdf.text(value || '-', fx, fy + 2.4);
  };
  drawField('MATRÍCULA', formatRegistration(person.registrationNumber) || '-', 3, y);
  drawField('CPF', formatCPF(person.cpf) || '-', CARD_W / 2, y);
  y += 5.5;
  drawField('NASCIMENTO', person.birthDate ? formatDateForDisplay(person.birthDate) : '-', 3, y);
  const validDate = new Date(Date.now() + s.validity_months * 30 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR');
  drawField('VALIDADE', validDate, CARD_W / 2, y);
  if (person.cafNumber) {
    y += 5.5;
    drawField('CAF/DAP', formatCafDap(person.cafNumber), 3, y);
  }

  await drawLogoBlock(pdf, s.logo_position, logoBase64, org.name, ON_W);
}

// ===== BACK =====
async function renderBack(
  pdf: jsPDF, person: IdCardPerson, s: IdCardSettings, org: OrgInfo, logoBase64: string | null,
  loadImg: (url: string) => Promise<string | null>,
) {
  const P = hexToRgb(s.color_primary);
  const ON_P = hexToRgb(s.color_text_on_primary);

  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, CARD_W, CARD_H, 'F');
  pdf.setFillColor(P[0], P[1], P[2]);
  pdf.rect(0, 0, CARD_W, 4, 'F');

  pdf.setTextColor(ON_P[0], ON_P[1], ON_P[2]);
  pdf.setFontSize(5);
  pdf.setFont('helvetica', 'bold');
  pdf.text('CARTEIRA DE IDENTIFICAÇÃO', CARD_W / 2, 2.8, { align: 'center' });

  pdf.setTextColor(80, 80, 80);
  pdf.setFontSize(4.5);
  pdf.setFont('helvetica', 'normal');
  let infoY = 8;
  if (org.cnpj) { pdf.text(`CNPJ: ${org.cnpj}`, CARD_W / 2, infoY, { align: 'center' }); infoY += 3; }
  const addr = [org.address, org.city, org.state].filter(Boolean).join(' - ');
  if (addr) {
    const addrLines = pdf.splitTextToSize(addr, CARD_W - 8);
    addrLines.forEach((line: string) => { pdf.text(line, CARD_W / 2, infoY, { align: 'center' }); infoY += 3; });
  }
  if (org.phone) { pdf.text(`Tel: ${org.phone}`, CARD_W / 2, infoY, { align: 'center' }); infoY += 3; }
  if (org.email) { pdf.text(`Email: ${org.email}`, CARD_W / 2, infoY, { align: 'center' }); infoY += 3; }

  if (s.show_signatures) {
    const sigY = CARD_H - 10;
    const w = 22;
    pdf.setDrawColor(120, 120, 120);
    pdf.setLineWidth(0.2);
    pdf.line(5, sigY, 5 + w, sigY);
    pdf.line(CARD_W - 5 - w, sigY, CARD_W - 5, sigY);
    pdf.setFontSize(3.5);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(80, 80, 80);
    pdf.text('Presidente', 5 + w / 2, sigY + 2.5, { align: 'center' });
    pdf.text('Cooperado(a)', CARD_W - 5 - w / 2, sigY + 2.5, { align: 'center' });

    if (person.signatureUrl) {
      try {
        const sigB64 = await loadImg(person.signatureUrl);
        if (sigB64) {
          const sigW = w;
          const sigH = 6;
          pdf.addImage(sigB64, 'PNG', CARD_W - 5 - w, sigY - sigH + 0.5, sigW, sigH);
        }
      } catch { /* ignore */ }
    }
  }

  pdf.setTextColor(140, 140, 140);
  pdf.setFontSize(3);
  pdf.setFont('helvetica', 'italic');
  pdf.text('Documento de uso pessoal e intransferível.', CARD_W / 2, CARD_H - 1.8, { align: 'center' });

  if (logoBase64) {
    const wm = 14;
    try {
      (pdf as any).setGState(new (pdf as any).GState({ opacity: 0.08 }));
      pdf.addImage(logoBase64, 'PNG', CARD_W / 2 - wm / 2, CARD_H / 2 - wm / 2, wm, wm);
      (pdf as any).setGState(new (pdf as any).GState({ opacity: 1 }));
    } catch { /* ignore */ }
  }
}

export async function generateIdCardsPdf(opts: BuildOpts) {
  const { people, settings, org, logoBase64, loadImageAsBase64, fileName } = opts;
  const pdf = new jsPDF({ unit: 'mm', format: [CARD_W, CARD_H], orientation: 'landscape' });

  for (let i = 0; i < people.length; i++) {
    if (i > 0) pdf.addPage([CARD_W, CARD_H], 'landscape');
    const person = people[i];
    switch (settings.layout_variant) {
      case 'modern': await renderModernFront(pdf, person, settings, org, logoBase64, loadImageAsBase64); break;
      case 'minimal': await renderMinimalFront(pdf, person, settings, org, logoBase64, loadImageAsBase64); break;
      case 'classic':
      default: await renderClassicFront(pdf, person, settings, org, logoBase64, loadImageAsBase64); break;
    }
    // Back page
    pdf.addPage([CARD_W, CARD_H], 'landscape');
    await renderBack(pdf, person, settings, org, logoBase64, loadImageAsBase64);
  }

  pdf.save(fileName || 'carteirinhas.pdf');
}
