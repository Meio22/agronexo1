import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState, useCallback, useRef } from 'react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { MapPin, Building2, Edit2, Navigation } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { toast } from 'sonner';

// Fix default marker icons
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

interface Cooperativa {
  id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  status_homologacao: string;
  latitude: number | null;
  longitude: number | null;
  endereco: string | null;
}

const PnaeGeo = () => {
  const { pnaeUser } = usePnaeAuth();
  const [cooperativas, setCooperativas] = useState<Cooperativa[]>([]);
  const [loading, setLoading] = useState(true);
  const [editModal, setEditModal] = useState<Cooperativa | null>(null);
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [saving, setSaving] = useState(false);

  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.Marker[]>([]);

  const fetchData = useCallback(async () => {
    if (!pnaeUser?.prefeitura_id) return;
    setLoading(true);
    const { data } = await invokePnae('pnae-prefeituras', {
      body: { action: 'list-cooperativas-geo', prefeitura_id: pnaeUser.prefeitura_id },
    });
    if (data?.cooperativas) setCooperativas(data.cooperativas);
    setLoading(false);
  }, [pnaeUser?.prefeitura_id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Initialize and update map
  useEffect(() => {
    if (loading || !mapContainerRef.current) return;

    // Initialize map if not yet created
    if (!mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current).setView([-14.235, -51.925], 4);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(mapRef.current);
    }

    // Clear existing markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    const geoCoops = cooperativas.filter(c => c.latitude && c.longitude);

    geoCoops.forEach(c => {
      const marker = L.marker([c.latitude!, c.longitude!])
        .addTo(mapRef.current!)
        .bindPopup(`<strong>${c.nome}</strong><br/>${[c.cidade, c.estado].filter(Boolean).join('/')}${c.endereco ? '<br/>' + c.endereco : ''}`);
      markersRef.current.push(marker);
    });

    if (geoCoops.length > 0) {
      const bounds = L.latLngBounds(geoCoops.map(c => [c.latitude!, c.longitude!] as [number, number]));
      mapRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 12 });
    }

    return () => {};
  }, [loading, cooperativas]);

  // Cleanup map on unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  const geoCoops = cooperativas.filter(c => c.latitude && c.longitude);
  const noGeoCoops = cooperativas.filter(c => !c.latitude || !c.longitude);

  const openEdit = (c: Cooperativa) => {
    setEditModal(c);
    setEditLat(c.latitude?.toString() || '');
    setEditLng(c.longitude?.toString() || '');
    setEditEnd(c.endereco || '');
  };

  const handleSave = async () => {
    if (!editModal) return;
    setSaving(true);
    const lat = editLat ? parseFloat(editLat) : null;
    const lng = editLng ? parseFloat(editLng) : null;
    const { data } = await invokePnae('pnae-prefeituras', {
      body: {
        action: 'update-cooperativa-geo',
        cooperativa_id: editModal.id,
        latitude: lat,
        longitude: lng,
        endereco: editEnd || null,
      },
    });
    if (data?.cooperativa) {
      toast.success('Localização atualizada com sucesso');
      setEditModal(null);
      fetchData();
    } else {
      toast.error('Erro ao salvar localização');
    }
    setSaving(false);
  };

  const focusOnMap = (c: Cooperativa) => {
    if (c.latitude && c.longitude && mapRef.current) {
      mapRef.current.flyTo([c.latitude, c.longitude], 12, { duration: 1.5 });
    }
  };

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <MapPin className="h-6 w-6 text-primary" />
            Georreferenciamento
          </h1>
          <p className="text-muted-foreground">Visualize e gerencie a localização das cooperativas vinculadas</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Navigation className="h-4 w-4" />
                  Mapa das Cooperativas ({geoCoops.length} georreferenciada{geoCoops.length !== 1 ? 's' : ''})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div ref={mapContainerRef} className="h-[400px] w-full rounded-b-lg" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4" />
                  Cooperativas ({cooperativas.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {cooperativas.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">Nenhuma cooperativa vinculada.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cooperativa</TableHead>
                        <TableHead>Cidade/UF</TableHead>
                        <TableHead>Endereço</TableHead>
                        <TableHead>Coordenadas</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cooperativas.map(c => (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">{c.nome}</TableCell>
                          <TableCell>{[c.cidade, c.estado].filter(Boolean).join('/') || '-'}</TableCell>
                          <TableCell className="max-w-[200px] truncate">{c.endereco || '-'}</TableCell>
                          <TableCell>
                            {c.latitude && c.longitude ? (
                              <button
                                onClick={() => focusOnMap(c)}
                                className="text-xs text-primary underline hover:no-underline cursor-pointer"
                              >
                                {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
                              </button>
                            ) : (
                              <Badge variant="outline" className="text-xs">Sem coordenadas</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.latitude ? 'default' : 'secondary'}>
                              {c.latitude ? 'Georreferenciada' : 'Pendente'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                              <Edit2 className="h-4 w-4 mr-1" />
                              Editar
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {noGeoCoops.length > 0 && (
              <Card className="border-dashed border-destructive/50">
                <CardContent className="pt-4">
                  <p className="text-sm text-muted-foreground">
                    <strong>{noGeoCoops.length}</strong> cooperativa{noGeoCoops.length !== 1 ? 's' : ''} sem georreferenciamento:
                    {' '}{noGeoCoops.map(c => c.nome).join(', ')}
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      <Dialog open={!!editModal} onOpenChange={() => setEditModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Localização — {editModal?.nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Endereço</Label>
              <Input value={editEnd} onChange={e => setEditEnd(e.target.value)} placeholder="Rua, número, bairro..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Latitude</Label>
                <Input type="number" step="any" value={editLat} onChange={e => setEditLat(e.target.value)} placeholder="-14.235" />
              </div>
              <div>
                <Label>Longitude</Label>
                <Input type="number" step="any" value={editLng} onChange={e => setEditLng(e.target.value)} placeholder="-51.925" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Dica: Use o Google Maps para encontrar as coordenadas (clique com botão direito no mapa).
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditModal(null)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PnaeGeo;
