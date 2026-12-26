import React from 'react';
import { IdCardSettings } from '@/hooks/useIdCardSettings';
import { formatCPF, formatCafDap, formatRegistration } from '@/utils/documentFormat';

interface IdCardPreviewProps {
  settings: IdCardSettings;
  cooperativeName?: string;
  logoUrl?: string | null;
  memberName?: string;
  width?: number; // px
  cpf?: string | null;
  registrationNumber?: number | string | null;
  cafNumber?: string | null;
  photoUrl?: string | null;
  validUntil?: string | null;
}

// Real card aspect ratio: 85.6 x 54 mm
const ASPECT = 85.6 / 54;

const logoCornerStyle = (pos: IdCardSettings['logo_position']): React.CSSProperties => {
  const base: React.CSSProperties = { position: 'absolute', display: 'flex', alignItems: 'center', gap: 4 };
  switch (pos) {
    case 'top_left': return { ...base, top: '6%', left: '4%' };
    case 'top_right': return { ...base, top: '6%', right: '4%', flexDirection: 'row-reverse' };
    case 'bottom_left': return { ...base, bottom: '6%', left: '4%' };
    case 'bottom_right':
    default: return { ...base, bottom: '6%', right: '4%', flexDirection: 'row-reverse' };
  }
};

const IdCardPreview: React.FC<IdCardPreviewProps> = ({
  settings, cooperativeName = 'COOPERATIVA', logoUrl, memberName = 'NOME DO COOPERADO', width = 360,
  cpf, registrationNumber, cafNumber, photoUrl, validUntil,
}) => {
  const height = width / ASPECT;
  const { color_primary, color_secondary, color_label, color_text_on_primary, color_text_on_white, color_light_bg } = settings;

  const cpfText = formatCPF(cpf) || '000.000.000-00';
  const regText = formatRegistration(registrationNumber) || '001234';
  const cafText = formatCafDap(cafNumber);
  const validText = validUntil
    || new Date(Date.now() + (settings.validity_months || 12) * 30 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR');

  const PhotoBox = ({ style }: { style: React.CSSProperties }) => (
    photoUrl ? (
      <img src={photoUrl} alt="Foto do cooperado" style={{ ...style, objectFit: 'cover' }} />
    ) : (
      <div style={style} />
    )
  );

  const Logo = (
    <div style={logoCornerStyle(settings.logo_position)}>
      {logoUrl ? (
        <img src={logoUrl} alt="" style={{ width: height * 0.18, height: height * 0.18, objectFit: 'contain' }} />
      ) : (
        <div style={{ width: height * 0.18, height: height * 0.18, background: '#fff', border: `1px solid ${color_primary}`, borderRadius: 4 }} />
      )}
    </div>
  );

  const containerStyle: React.CSSProperties = {
    position: 'relative',
    width,
    height,
    borderRadius: 10,
    overflow: 'hidden',
    boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
    fontFamily: 'Helvetica, Arial, sans-serif',
  };

  if (settings.layout_variant === 'classic') {
    return (
      <div style={containerStyle}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '62%', background: color_primary }} />
        <div style={{ position: 'absolute', top: '62%', left: 0, right: 0, height: 4, background: color_secondary }} />
        <div style={{ position: 'absolute', top: 'calc(62% + 4px)', left: 0, right: 0, bottom: 0, background: '#fff' }} />
        <span style={{ position: 'absolute', top: '6%', right: '4%', background: color_secondary, color: color_text_on_primary, fontSize: 8, padding: '2px 6px', borderRadius: 6, fontWeight: 700 }}>COOPERADO(A)</span>
        {cafText && (
          <span style={{ position: 'absolute', top: '7%', left: '5%', color: color_text_on_primary, fontSize: 7, opacity: 0.95 }}>
            Nº CAF: {cafText}
          </span>
        )}
        <div style={{ position: 'absolute', top: '22%', left: '5%', right: '5%', color: color_text_on_primary }}>
          <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: 0.3 }}>{memberName.toUpperCase()}</div>
          <div style={{ fontSize: 7, color: color_label, marginTop: 2 }}>nome do cooperado</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 9 }}>
            <div>
              <div style={{ fontSize: 6, color: color_label }}>MATRÍCULA</div>
              <div style={{ fontWeight: 700 }}>{regText}</div>
            </div>
            <div>
              <div style={{ fontSize: 6, color: color_label }}>CPF</div>
              <div style={{ fontWeight: 700 }}>{cpfText}</div>
            </div>
          </div>
        </div>
        <PhotoBox style={{ position: 'absolute', left: '5%', bottom: '8%', width: height * 0.22, height: height * 0.22, background: color_light_bg, border: `1px solid ${color_primary}`, borderRadius: 4 }} />
        {Logo}
      </div>
    );
  }

  if (settings.layout_variant === 'modern') {
    return (
      <div style={{ ...containerStyle, background: color_primary, color: color_text_on_primary, display: 'flex' }}>
        <div style={{ width: '38%', background: color_secondary, padding: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <PhotoBox style={{ width: '78%', aspectRatio: '1', background: color_light_bg, borderRadius: 6 }} />
          <div style={{ marginTop: 6, fontSize: 7, color: color_text_on_primary, opacity: 0.9 }}>COOPERADO</div>
        </div>
        <div style={{ flex: 1, padding: 10, position: 'relative' }}>
          <div style={{ fontSize: 12, fontWeight: 800 }}>{memberName.toUpperCase()}</div>
          <div style={{ fontSize: 6, color: color_label, marginTop: 4 }}>MATRÍCULA</div>
          <div style={{ fontSize: 9, fontWeight: 700 }}>{regText}</div>
          <div style={{ fontSize: 6, color: color_label, marginTop: 4 }}>CPF</div>
          <div style={{ fontSize: 9, fontWeight: 700 }}>{cpfText}</div>
          {cafText && (
            <>
              <div style={{ fontSize: 6, color: color_label, marginTop: 4 }}>CAF/DAP</div>
              <div style={{ fontSize: 8, fontWeight: 700 }}>{cafText}</div>
            </>
          )}
          <div style={{ fontSize: 6, color: color_label, marginTop: 4 }}>VALIDADE</div>
          <div style={{ fontSize: 9, fontWeight: 700 }}>{validText}</div>
        </div>
        {Logo}
      </div>
    );
  }

  // minimal
  return (
    <div style={{ ...containerStyle, background: '#fff', color: color_text_on_white }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6, background: color_primary }} />
      <div style={{ position: 'absolute', top: 18, left: '5%', right: '5%' }}>
        <div style={{ fontSize: 7, color: color_secondary, fontWeight: 700, letterSpacing: 1 }}>COOPERADO</div>
        <div style={{ fontSize: 13, fontWeight: 800, marginTop: 2 }}>{memberName.toUpperCase()}</div>
        <div style={{ height: 1, background: color_primary, opacity: 0.3, marginTop: 6, width: '40%' }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 8, fontSize: 8 }}>
          <div>
            <div style={{ fontSize: 6, color: color_secondary }}>MATRÍCULA</div>
            <div style={{ fontWeight: 600 }}>{regText}</div>
          </div>
          <div>
            <div style={{ fontSize: 6, color: color_secondary }}>CPF</div>
            <div style={{ fontWeight: 600 }}>{cpfText}</div>
          </div>
          {cafText && (
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ fontSize: 6, color: color_secondary }}>CAF/DAP</div>
              <div style={{ fontWeight: 600 }}>{cafText}</div>
            </div>
          )}
        </div>
      </div>
      <PhotoBox style={{ position: 'absolute', top: 14, right: '5%', width: height * 0.24, height: height * 0.24, background: color_light_bg, border: `1px solid ${color_primary}`, borderRadius: 4 }} />
      {Logo}
    </div>
  );
};

export default IdCardPreview;
