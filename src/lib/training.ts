export const TRAINING_CATEGORIES = ['Geral', 'Membros', 'Produção', 'Estoque e Logística', 'Financeiro', 'Vendas', 'NF-e', 'PNAE', 'App do cooperado', 'Configurações'];
export interface TrainingVideo { id: string; title: string; description: string | null; category: string; sort_order: number; storage_path: string | null; youtube_url: string | null; is_published: boolean; created_at: string }
export const youtubeEmbed = (url: string) => {
  const m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
};
