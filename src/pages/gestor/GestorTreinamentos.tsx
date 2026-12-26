import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Video, Plus, Pencil, Trash2, Eye } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { TRAINING_CATEGORIES, TrainingVideo } from '@/lib/training';
import { TrainingPlayer } from '@/components/training/TrainingPlayer';

const MAX = 500 * 1024 * 1024;
const empty = { title: '', description: '', category: 'Geral', sort_order: 0, youtube_url: '', is_published: true };

function uploadWithProgress(path: string, file: File, token: string, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/training-videos/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status < 300) return resolve();
      let msg = xhr.responseText; try { msg = JSON.parse(xhr.responseText).message; } catch { /* */ }
      reject(new Error(/exceeded|too large/i.test(msg) ? 'Arquivo maior que o permitido pelo armazenamento. Use um vídeo menor ou um link do YouTube.' : msg));
    };
    xhr.onerror = () => reject(new Error('Falha de conexão no envio'));
    xhr.send(file);
  });
}

const GestorTreinamentos = () => {
  const [list, setList] = useState<TrainingVideo[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TrainingVideo | null>(null);
  const [form, setForm] = useState<any>(empty);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [preview, setPreview] = useState<TrainingVideo | null>(null);

  const load = async () => {
    const { data, error } = await supabase.from('training_videos' as any).select('*').order('category').order('sort_order');
    if (error) toast.error(error.message); else setList((data as any) || []);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(empty); setFile(null); setProgress(null); setOpen(true); };
  const openEdit = (v: TrainingVideo) => { setEditing(v); setForm({ ...v, description: v.description || '', youtube_url: v.youtube_url || '' }); setFile(null); setProgress(null); setOpen(true); };

  const save = async () => {
    if (!form.title.trim()) return toast.error('Informe o título');
    if (!file && !form.youtube_url && !editing?.storage_path) return toast.error('Envie um arquivo de vídeo ou informe um link do YouTube');
    if (file && file.size > MAX) return toast.error('O vídeo passa de 500 MB');
    let storage_path = editing?.storage_path || null;
    if (file) {
      const { data: s } = await supabase.auth.getSession();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
      const path = `${crypto.randomUUID()}.${ext}`;
      try { setProgress(0); await uploadWithProgress(path, file, s.session?.access_token || '', setProgress); }
      catch (e: any) { setProgress(null); return toast.error(e.message); }
      if (storage_path) await supabase.storage.from('training-videos').remove([storage_path]);
      storage_path = path;
    }
    const payload = { title: form.title.trim(), description: form.description || null, category: form.category, sort_order: Number(form.sort_order) || 0, is_published: form.is_published, youtube_url: file ? null : form.youtube_url || null, storage_path: form.youtube_url && !file ? null : storage_path };
    const q = editing ? supabase.from('training_videos' as any).update(payload).eq('id', editing.id) : supabase.from('training_videos' as any).insert(payload);
    const { error } = await q;
    setProgress(null);
    if (error) return toast.error(error.message);
    toast.success('Vídeo salvo'); setOpen(false); load();
  };

  const togglePub = async (v: TrainingVideo) => { await supabase.from('training_videos' as any).update({ is_published: !v.is_published }).eq('id', v.id); load(); };
  const remove = async (v: TrainingVideo) => {
    if (!confirm(`Excluir "${v.title}"?`)) return;
    if (v.storage_path) await supabase.storage.from('training-videos').remove([v.storage_path]);
    await supabase.from('training_videos' as any).delete().eq('id', v.id); load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold flex items-center gap-2"><Video className="h-6 w-6" /> Treinamentos</h1>
          <p className="text-sm text-muted-foreground">Vídeos exibidos para todas as organizações em Configurações → Treinamentos.</p></div>
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Novo vídeo</Button>
      </div>
      <Card><CardHeader><CardTitle className="text-base">{list.length} vídeo(s)</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {list.length === 0 && <div className="text-sm text-muted-foreground">Nenhum vídeo cadastrado.</div>}
          {list.map((v) => (
            <div key={v.id} className="border rounded-md p-3 flex flex-wrap items-center gap-3 justify-between">
              <div>
                <div className="font-medium">{v.title}</div>
                <div className="text-xs text-muted-foreground flex gap-2 items-center"><Badge variant="outline">{v.category}</Badge>ordem {v.sort_order} · {v.youtube_url ? 'YouTube' : 'arquivo'}</div>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={v.is_published} onCheckedChange={() => togglePub(v)} /><span className="text-xs w-16">{v.is_published ? 'Publicado' : 'Oculto'}</span>
                <Button size="sm" variant="outline" onClick={() => setPreview(v)}><Eye className="h-4 w-4" /></Button>
                <Button size="sm" variant="outline" onClick={() => openEdit(v)}><Pencil className="h-4 w-4" /></Button>
                <Button size="sm" variant="outline" onClick={() => remove(v)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </CardContent></Card>

      <Dialog open={open} onOpenChange={(o) => progress === null && setOpen(o)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? 'Editar vídeo' : 'Novo vídeo'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Título *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><Label>Descrição</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Categoria</Label><Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{TRAINING_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Ordem</Label><Input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} /></div>
            </div>
            <div><Label>Arquivo de vídeo (MP4/WebM, até 500 MB)</Label><Input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              {editing?.storage_path && !file && <p className="text-xs text-muted-foreground">Já tem um arquivo enviado. Escolha outro para substituir.</p>}</div>
            <div><Label>ou link do YouTube</Label><Input value={form.youtube_url} disabled={!!file} onChange={(e) => setForm({ ...form, youtube_url: e.target.value })} placeholder="https://youtube.com/watch?v=..." /></div>
            <div className="flex items-center gap-2"><Switch checked={form.is_published} onCheckedChange={(v) => setForm({ ...form, is_published: v })} /><Label>Publicado</Label></div>
            {progress !== null && <div className="space-y-1"><Progress value={progress} /><div className="text-xs text-muted-foreground">Enviando... {progress}%</div></div>}
          </div>
          <DialogFooter><Button variant="outline" disabled={progress !== null} onClick={() => setOpen(false)}>Cancelar</Button><Button disabled={progress !== null} onClick={save}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{preview?.title}</DialogTitle></DialogHeader>{preview && <TrainingPlayer video={preview} />}</DialogContent>
      </Dialog>
    </div>
  );
};
export default GestorTreinamentos;
