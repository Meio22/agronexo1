import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PlayCircle, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { TrainingVideo } from '@/lib/training';
import { TrainingPlayer } from '@/components/training/TrainingPlayer';

export const TrainingVideosTab = () => {
  const [videos, setVideos] = useState<TrainingVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<TrainingVideo | null>(null);
  useEffect(() => {
    supabase.from('training_videos' as any).select('*').eq('is_published', true).order('category').order('sort_order').then(({ data }) => { setVideos((data as any) || []); setLoading(false); });
  }, []);
  const groups = useMemo(() => {
    const f = videos.filter((v) => `${v.title} ${v.description || ''}`.toLowerCase().includes(q.toLowerCase()));
    return f.reduce<Record<string, TrainingVideo[]>>((a, v) => { (a[v.category] ||= []).push(v); return a; }, {});
  }, [videos, q]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Treinamentos</CardTitle>
        <p className="text-sm text-muted-foreground">Vídeos que ensinam a usar o sistema.</p>
        <div className="flex items-center gap-2 pt-2"><Search className="h-4 w-4 text-muted-foreground" /><Input placeholder="Buscar vídeo..." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" /></div>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading && <div className="text-sm text-muted-foreground">Carregando...</div>}
        {!loading && Object.keys(groups).length === 0 && <div className="text-sm text-muted-foreground">Nenhum vídeo disponível ainda.</div>}
        {Object.entries(groups).map(([cat, list]) => (
          <div key={cat}>
            <h3 className="font-semibold mb-2">{cat}</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {list.map((v) => (
                <button key={v.id} onClick={() => setOpen(v)} className="text-left border rounded-md p-3 hover:bg-muted transition-colors flex gap-3">
                  <PlayCircle className="h-8 w-8 text-primary shrink-0" />
                  <div><div className="font-medium">{v.title}</div>{v.description && <div className="text-xs text-muted-foreground line-clamp-2">{v.description}</div>}</div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader><DialogTitle>{open?.title}</DialogTitle></DialogHeader>
          {open && <TrainingPlayer video={open} />}
          {open?.description && <p className="text-sm text-muted-foreground">{open.description}</p>}
        </DialogContent>
      </Dialog>
    </Card>
  );
};
