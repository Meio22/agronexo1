
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Check, ChevronsUpDown, Upload, X } from 'lucide-react';
import { uploadFile, getFileUrl } from '@/utils/fileUpload';
import { toast } from 'sonner';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Product {
  id: string;
  name: string;
  category?: string;
  unit: string;
  description?: string;
  image_url?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface Category {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (productData: any) => void;
  product?: Product;
  categories?: Category[];
  isLoading: boolean;
}

const ProductModal = ({ isOpen, onClose, onSubmit, product, categories = [], isLoading }: ProductModalProps) => {
  const [formData, setFormData] = useState({
    name: product?.name || '',
    category: product?.category || '',
    unit: product?.unit || 'kg',
    description: product?.description || '',
    image_url: product?.image_url || '',
    is_active: product?.is_active ?? true
  });
  const [open, setOpen] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imagePreview, setImagePreview] = useState<string>(product?.image_url || '');

  useEffect(() => {
    if (product) {
      setFormData({
        name: product.name,
        category: product.category || '',
        unit: product.unit,
        description: product.description || '',
        image_url: product.image_url || '',
        is_active: product.is_active
      });
      setImagePreview(product.image_url || '');
    } else {
      setFormData({
        name: '',
        category: '',
        unit: 'kg',
        description: '',
        image_url: '',
        is_active: true
      });
      setImagePreview('');
    }
    setCustomCategory('');
  }, [product, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const result = await uploadFile(file, 'product-images');
      if (result.success && result.filePath) {
        const imageUrl = getFileUrl('product-images', result.filePath);
        setFormData(prev => ({ ...prev, image_url: imageUrl }));
        setImagePreview(imageUrl);
        toast.success('Imagem carregada com sucesso!');
      } else {
        toast.error('Erro ao carregar imagem: ' + result.error);
      }
    } catch (error) {
      toast.error('Erro inesperado ao carregar imagem');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemoveImage = () => {
    setFormData(prev => ({ ...prev, image_url: '' }));
    setImagePreview('');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{product ? 'Editar Produto' : 'Cadastrar Novo Produto'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Nome do Produto *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Ex: Café, Milho, Feijão"
              required
            />
          </div>

          <div>
            <Label>Foto do Produto</Label>
            <div className="space-y-4">
              {imagePreview ? (
                <div className="relative w-32 h-32 border border-border rounded-lg overflow-hidden">
                  <img 
                    src={imagePreview} 
                    alt="Preview do produto" 
                    className="w-full h-full object-cover"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute top-1 right-1 h-6 w-6"
                    onClick={handleRemoveImage}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ) : (
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-4 text-center">
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground mb-2">Clique para selecionar uma imagem</p>
                </div>
              )}
              <Input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleImageUpload(file);
                  }
                }}
                disabled={uploadingImage}
                className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/80"
              />
              {uploadingImage && (
                <p className="text-sm text-muted-foreground">Carregando imagem...</p>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="category">Categoria</Label>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={open}
                  className="w-full justify-between"
                >
                  {formData.category || "Selecione uma categoria..."}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-full p-0">
                <Command>
                  <CommandInput 
                    placeholder="Buscar categoria..." 
                    value={customCategory}
                    onValueChange={setCustomCategory}
                  />
                  <CommandList>
                    <CommandEmpty>
                      {customCategory && (
                        <div className="p-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              handleChange('category', customCategory);
                              setOpen(false);
                              setCustomCategory('');
                            }}
                            className="w-full"
                          >
                            Criar "{customCategory}"
                          </Button>
                        </div>
                      )}
                      {!customCategory && "Nenhuma categoria encontrada."}
                    </CommandEmpty>
                    <CommandGroup>
                      {categories.map((category) => (
                        <CommandItem
                          key={category.id}
                          value={category.name}
                          onSelect={(currentValue) => {
                            handleChange('category', currentValue);
                            setOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              formData.category === category.name ? "opacity-100" : "opacity-0"
                            )}
                          />
                          {category.name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <p className="text-sm text-muted-foreground mt-1">
              Selecione uma categoria existente ou digite uma nova para criar
            </p>
          </div>

          <div>
            <Label htmlFor="unit">Unidade de Medida</Label>
            <Select value={formData.unit} onValueChange={(value) => handleChange('unit', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="kg">Quilograma (kg)</SelectItem>
                <SelectItem value="ton">Tonelada (ton)</SelectItem>
                <SelectItem value="l">Litro (l)</SelectItem>
                <SelectItem value="un">Unidade (un)</SelectItem>
                <SelectItem value="sc">Saca (sc)</SelectItem>
                <SelectItem value="cx">Caixa (cx)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="description">Descrição</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => handleChange('description', e.target.value)}
              rows={3}
              placeholder="Descrição adicional do produto"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Salvando...' : (product ? 'Atualizar' : 'Cadastrar')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default ProductModal;
