import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { TrainingVideo, youtubeEmbed } from '@/lib/training';

export const TrainingPlayer = ({ video }: { video: TrainingVideo }) => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (video.storage_path) supabase.storage.from('training-videos').createSignedUrl(video.storage_path, 3600).then(({ data }) => setUrl(data?.signedUrl || null));
  }, [video.id]);
  if (video.youtube_url) {
    const e = youtubeEmbed(video.youtube_url);
    return e ? <iframe src={e} title={video.title} className="w-full aspect-video rounded-md" allowFullScreen allow="autoplay; encrypted-media" /> : <a href={video.youtube_url} target="_blank" rel="noreferrer" className="text-primary underline">Abrir vídeo</a>;
  }
  if (!url) return <div className="w-full aspect-video rounded-md bg-muted flex items-center justify-center text-sm text-muted-foreground">Carregando vídeo...</div>;
  return <video src={url} controls className="w-full aspect-video rounded-md bg-foreground" />;
};
