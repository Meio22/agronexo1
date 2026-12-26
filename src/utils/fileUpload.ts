
import { supabase } from '@/integrations/supabase/client';

export interface UploadResult {
  success: boolean;
  filePath?: string;
  error?: string;
}

export const uploadFile = async (
  file: File,
  bucket: string,
  folder?: string
): Promise<UploadResult> => {
  try {
    const fileExt = file.name.split('.').pop();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = folder ? `${folder}/${fileName}` : fileName;

    console.log(`Uploading file to bucket: ${bucket}, path: ${filePath}`);

    const { error } = await supabase.storage
      .from(bucket)
      .upload(filePath, file);

    if (error) {
      console.error('Upload error:', error);
      return { success: false, error: error.message };
    }

    console.log(`File uploaded successfully to: ${filePath}`);
    return { success: true, filePath };
  } catch (error) {
    console.error('Upload error:', error);
    return { success: false, error: 'Erro inesperado durante o upload' };
  }
};

export const deleteFile = async (
  bucket: string,
  filePath: string
): Promise<boolean> => {
  try {
    console.log(`Deleting file from bucket: ${bucket}, path: ${filePath}`);
    
    const { error } = await supabase.storage
      .from(bucket)
      .remove([filePath]);

    if (error) {
      console.error('Delete error:', error);
      return false;
    }

    console.log(`File deleted successfully: ${filePath}`);
    return true;
  } catch (error) {
    console.error('Delete error:', error);
    return false;
  }
};

const PUBLIC_BUCKETS = ['product-images', 'member-photos', 'cooperative-participation'];

/** Link temporário (1h) para buckets privados; link público para os públicos. */
export const getSignedFileUrl = async (bucket: string, filePath: string, download?: string): Promise<string> => {
  const path = filePath.includes('/storage/v1/object/') ? decodeURIComponent(filePath.split(`/${bucket}/`).pop() || filePath) : filePath;
  if (PUBLIC_BUCKETS.includes(bucket)) return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600, download ? { download } : undefined);
  if (error || !data) throw new Error(/not found|object/i.test(error?.message || '') ? 'Arquivo não encontrado — envie o contrato novamente' : (error?.message || 'Não foi possível abrir o arquivo'));
  return data.signedUrl;
};

/** Abre o arquivo numa nova aba (ou baixa) sem ser bloqueado como pop-up. */
export const openStorageFile = async (bucket: string, filePath: string, download?: string) => {
  const w = download ? null : window.open('', '_blank');
  try {
    const url = await getSignedFileUrl(bucket, filePath, download);
    if (w) w.location.href = url;
    else { const a = document.createElement('a'); a.href = url; a.target = '_blank'; if (download) a.download = download; document.body.appendChild(a); a.click(); a.remove(); }
  } catch (e) { w?.close(); throw e; }
};

export const getFileUrl = (bucket: string, filePath: string): string => {
  const { data } = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath);
  
  return data.publicUrl;
};
