import { useEffect, useRef, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCadastrosVenda } from '@/hooks/useVendas';
import { chamarFuncao } from '@/lib/ia';
import { vendaDaLeitura, type Conferencia, type Leitura } from '@/lib/leitura';
import { lerPdf, MAX_PAGINAS_FOTO } from '@/lib/lerPdf';
import { FORMAS, vendaVazia, type FormVenda } from '@/lib/vendas';

export interface VendaLida { form: FormVenda; aviso?: string; conferencia?: Conferencia; arquivo?: File }
interface Props { open: boolean; onOpenChange: (o: boolean) => void; organizationId: string; onPronto: (v: VendaLida) => void }
const LIMITE_TEXTO = 60000;

export function LerDocumentoDialog({ open, onOpenChange, organizationId, onPronto }: Props) {
  const [forma, setForma] = useState('Contrato');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [andamento, setAndamento] = useState('');
  const [erro, setErro] = useState('');
  const controle = useRef<AbortController | null>(null);
  const { data: cad, isError } = useCadastrosVenda(organizationId, open);

  useEffect(() => {
    if (open) { setArquivo(null); setErro(''); setAndamento(''); setForma('Contrato'); }
    return () => controle.current?.abort();
  }, [open]);

  const escolher = (f: File | null) => {
    setErro('');
    const problema = !f ? '' : f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name) ? 'Escolha um arquivo PDF.' : f.size > 25e6 ? 'O arquivo passa de 25 MB.' : '';
    setErro(problema);
    setArquivo(problema ? null : f);
  };
  const ler = async () => {
    if (!arquivo || !cad) return;
    const c = new AbortController();
    controle.current = c;
    setErro(''); setAndamento('Abrindo o PDF...');
    try {
      const pdf = await lerPdf(arquivo, (t) => { if (!c.signal.aborted) setAndamento(t); }, c.signal);
      if (c.signal.aborted) return;
      setAndamento('A IA está lendo o documento. Isso pode levar até um minuto...');
      const lido = await chamarFuncao<Leitura>('ia', { action: 'ler_contrato', organization_id: organizationId, forma, texto: pdf.texto.slice(0, LIMITE_TEXTO) }, c.signal);
      if (c.signal.aborted) return;
      const cortado = pdf.texto.length > LIMITE_TEXTO || (pdf.escaneado && pdf.paginas > MAX_PAGINAS_FOTO);
      onPronto({ ...vendaDaLeitura(lido, forma, cad.clientes, cad.produtos, pdf.escaneado), arquivo, aviso: cortado ? 'O documento é longo e só o começo foi lido. Confira se falta algum item.' : undefined });
    } catch (e) {
      if (!c.signal.aborted) setErro((e as Error).message);
    } finally {
      if (controle.current === c) setAndamento('');
    }
  };
  const parar = () => { controle.current?.abort(); controle.current = null; setAndamento(''); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ler documento com IA</DialogTitle>
          <DialogDescription>A IA preenche a venda a partir do PDF. Você confere tudo antes de salvar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ler-forma">Tipo de documento</Label>
            <select id="ler-forma" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={forma} disabled={!!andamento} onChange={(e) => setForma(e.target.value)}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ler-arquivo">Arquivo PDF</Label>
            <Input id="ler-arquivo" type="file" accept="application/pdf,.pdf" disabled={!!andamento} onChange={(e) => escolher(e.target.files?.[0] ?? null)} />
          </div>
          <p className="text-sm text-muted-foreground">O texto do documento é enviado para a DeepSeek, sem os CPFs. PDF escaneado também funciona, mas demora mais. O arquivo fica guardado na venda.</p>
          <p role="status" className="flex items-center gap-2 text-sm empty:hidden">{andamento && <><Loader2 className="h-4 w-4 animate-spin" />{andamento}</>}</p>
          {(erro || isError) && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro || 'Não foi possível carregar clientes e produtos. Feche e abra de novo.'}</p>}
        </div>
        <DialogFooter className="gap-2">
          {andamento ? <Button type="button" variant="outline" onClick={parar}>Parar</Button> : <>
            <Button type="button" variant="outline" disabled={!arquivo} onClick={() => onPronto({ form: { ...vendaVazia(), forma }, arquivo: arquivo ?? undefined })}>Só anexar e preencher à mão</Button>
            <Button type="button" disabled={!arquivo || !cad} onClick={() => void ler()}><FileText className="mr-2 h-4 w-4" />Ler com IA</Button>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
