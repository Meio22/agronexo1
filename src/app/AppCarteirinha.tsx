import { useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import IdCardPreview from '@/components/IdCardPreview';
import { Button } from '@/components/ui/button';
import { Camera, Download, PenLine } from 'lucide-react';
import { generateIdCardsPdf, IdCardPerson } from '@/utils/idCardPdf';
import { DEFAULT_ID_CARD_SETTINGS } from '@/hooks/useIdCardSettings';
import { toast } from 'sonner';
import PhotoCropDialog from '@/components/app/PhotoCropDialog';
import SignatureDialog from '@/components/app/SignatureDialog';

function loadImageAsBase64(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export default function AppCarteirinha() {
  const { call } = useMemberAppApi();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sigOpen, setSigOpen] = useState(false);

  const load = async () => {
    try {
      const d = await call('id-card');
      setData(d);
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const settings = data?.settings || (data ? { organization_id: data.organization?.id || '', ...DEFAULT_ID_CARD_SETTINGS } : null);

  const handleDownload = async () => {
    if (!data?.member || !settings) return;
    try {
      const logoBase64 = data.organization?.logo_url ? await loadImageAsBase64(data.organization.logo_url) : null;
      const person: IdCardPerson = {
        name: data.member.name,
        cpf: data.member.cpf,
        role: 'Cooperado(a)',
        roleLabel: 'nome do cooperado',
        registrationNumber: data.member.registration_number,
        registrationDate: data.member.member_since,
        cafNumber: data.member.caf_dap_number,
        photoUrl: data.member.photo_url,
        signatureUrl: data.member.signature_url,
      };
      await generateIdCardsPdf({
        people: [person],
        settings,
        org: {
          name: data.organization?.name || 'Cooperativa',
          logoUrl: data.organization?.logo_url,
        },
        logoBase64,
        loadImageAsBase64,
        fileName: `carteirinha_${data.member.name.replace(/\s+/g, '_').toLowerCase()}.pdf`,
      });
    } catch (e: any) { toast.error('Erro ao gerar PDF: ' + e.message); }
  };

  const savePhoto = async (dataUrl: string) => {
    try {
      await call('id-card/photo', { method: 'POST', body: { imageBase64: dataUrl } });
      toast.success('Foto atualizada');
      await load();
    } catch (e: any) { toast.error(e.message); throw e; }
  };

  const saveSignature = async (dataUrl: string) => {
    try {
      await call('id-card/signature', { method: 'POST', body: { imageBase64: dataUrl } });
      toast.success('Assinatura registrada');
      await load();
    } catch (e: any) { toast.error(e.message); throw e; }
  };

  return (
    <MemberAppLayout title="Carteirinha Virtual">
      {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {data?.member && settings && (
        <div className="space-y-4">
          <div className="flex justify-center">
            <IdCardPreview
              settings={settings}
              cooperativeName={data.organization?.name || 'COOPERATIVA'}
              logoUrl={data.organization?.logo_url}
              memberName={data.member.name}
              cpf={data.member.cpf}
              registrationNumber={data.member.registration_number}
              cafNumber={data.member.caf_dap_number}
              photoUrl={data.member.photo_url}
              width={340}
            />
          </div>

          {data.member.photo_url && (
            <div className="flex flex-col items-center gap-1">
              <p className="text-xs text-muted-foreground">Foto atual</p>
              <img
                src={data.member.photo_url}
                alt="Foto do cooperado"
                className="w-20 h-[107px] object-cover rounded-md border"
              />
            </div>
          )}

          {data.member.signature_url && (
            <div className="flex flex-col items-center gap-1">
              <p className="text-xs text-muted-foreground">Assinatura registrada</p>
              <img
                src={data.member.signature_url}
                alt="Assinatura"
                className="h-16 object-contain rounded-md border bg-white px-2"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setPhotoOpen(true)}>
              <Camera className="h-4 w-4 mr-2" />
              {data.member.photo_url ? 'Trocar foto' : 'Enviar foto'}
            </Button>
            <Button variant="outline" onClick={() => setSigOpen(true)}>
              <PenLine className="h-4 w-4 mr-2" />
              {data.member.signature_url ? 'Refazer assinatura' : 'Assinatura'}
            </Button>
          </div>

          <Button className="w-full" onClick={handleDownload}>
            <Download className="h-4 w-4 mr-2" />Baixar PDF
          </Button>
        </div>
      )}

      <PhotoCropDialog open={photoOpen} onOpenChange={setPhotoOpen} onSave={savePhoto} />
      <SignatureDialog open={sigOpen} onOpenChange={setSigOpen} onSave={saveSignature} />
    </MemberAppLayout>
  );
}
