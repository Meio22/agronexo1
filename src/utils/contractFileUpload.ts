
import { supabase } from '@/integrations/supabase/client';

export const uploadContractFile = async (file: File, contractId: string): Promise<string> => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${contractId}-${Date.now()}.${fileExt}`;
  // Não incluir 'contracts/' no path, já que o bucket já se chama 'contracts'
  const filePath = fileName;

  const { data, error } = await supabase.storage
    .from('contracts')
    .upload(filePath, file);

  if (error) {
    throw new Error(`Erro ao fazer upload do arquivo: ${error.message}`);
  }

  return data.path;
};

export const downloadContractFile = async (filePath: string): Promise<string> => {
  const { data, error } = await supabase.storage.from('contracts').createSignedUrl(filePath, 3600);
  if (error || !data) throw new Error(error?.message || 'Não foi possível abrir o arquivo');
  return data.signedUrl;
};

export const deleteContractFile = async (filePath: string): Promise<void> => {
  const { error } = await supabase.storage
    .from('contracts')
    .remove([filePath]);

  if (error) {
    throw new Error(`Erro ao deletar arquivo: ${error.message}`);
  }
};
