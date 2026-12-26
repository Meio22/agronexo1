import React, { useState, useEffect, useCallback } from 'react';
import Map, { Marker, Source, Layer, NavigationControl } from 'react-map-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { MapPin, Route, Clock, Ruler, Loader2, AlertTriangle, Download, Building2, Flag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || 'pk.eyJ1IjoiY2ljbG91MjAyNCIsImEiOiJjbTUwMTIyOHMxMHZrMnhwbTJobXJubzRpIn0.41S41Hx5oM1YpV7NQ7m0Uw';

interface RouteMapOptimizerProps {
  isOpen: boolean;
  onClose: () => void;
  routeId: string;
  routeName: string;
}

interface CollectionPoint {
  memberId: string;
  memberName: string;
  latitude: number;
  longitude: number;
  productType: string;
  quantity: number;
  unit: string;
  address?: string;
}

interface CenterPoint {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
}

interface OptimizedResult {
  distance: number;
  duration: number;
  geometry: any;
  waypoints: { waypoint_index: number; name: string; location: [number, number] }[];
}

async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  if (!MAPBOX_TOKEN || !address) return null;
  try {
    const res = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(address)}.json?access_token=${MAPBOX_TOKEN}&country=BR&limit=1`
    );
    const geo = await res.json();
    if (geo.features?.length > 0) {
      const [lng, lat] = geo.features[0].center;
      return { lat, lng };
    }
  } catch (err) {
    console.error('Geocoding error:', err);
  }
  return null;
}

const RouteMapOptimizer: React.FC<RouteMapOptimizerProps> = ({
  isOpen,
  onClose,
  routeId,
  routeName,
}) => {
  const [points, setPoints] = useState<CollectionPoint[]>([]);
  const [origin, setOrigin] = useState<CenterPoint | null>(null);
  const [destination, setDestination] = useState<CenterPoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [optimizedResult, setOptimizedResult] = useState<OptimizedResult | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [viewState, setViewState] = useState({
    longitude: -47.9,
    latitude: -15.8,
    zoom: 8,
  });
  const { toast } = useToast();

  const loadCenter = async (id: string | null | undefined): Promise<CenterPoint | null> => {
    if (!id) return null;
    const { data } = await supabase
      .from('distribution_centers')
      .select('id, name, address, city, state, latitude, longitude')
      .eq('id', id)
      .maybeSingle();
    if (!data) return null;
    const addr = [data.address, (data as any).city, (data as any).state].filter(Boolean).join(', ');
    let lat = data.latitude ? Number(data.latitude) : null;
    let lng = data.longitude ? Number(data.longitude) : null;
    if ((!lat || !lng) && addr) {
      const g = await geocodeAddress(addr);
      if (g) {
        lat = g.lat; lng = g.lng;
        await supabase.from('distribution_centers').update({ latitude: lat, longitude: lng }).eq('id', id);
      }
    }
    if (lat == null || lng == null) return null;
    return { id: data.id, name: data.name, address: addr, latitude: lat, longitude: lng };
  };

  const fetchCollectionPoints = useCallback(async () => {
    setLoading(true);
    try {
      const { data: route } = await supabase
        .from('delivery_routes')
        .select('origin_center_id, destination_center_id')
        .eq('id', routeId)
        .maybeSingle();

      const [orig, dest] = await Promise.all([
        loadCenter((route as any)?.origin_center_id),
        loadCenter((route as any)?.destination_center_id),
      ]);
      setOrigin(orig);
      setDestination(dest);

      const { data, error } = await supabase
        .from('route_productions')
        .select(`
          *,
          member_production!inner(
            product_type,
            quantity,
            unit,
            member_id,
            members!inner(
              id,
              name,
              latitude,
              longitude,
              address,
              city,
              state
            )
          )
        `)
        .eq('route_id', routeId);

      if (error) throw error;

      const collectionPoints: CollectionPoint[] = [];
      const seenMembers = new Set<string>();

      for (const rp of data || []) {
        const member = (rp as any).member_production?.members;
        const production = (rp as any).member_production;
        if (!member || seenMembers.has(member.id)) continue;
        seenMembers.add(member.id);

        if (member.latitude && member.longitude) {
          collectionPoints.push({
            memberId: member.id,
            memberName: member.name,
            latitude: Number(member.latitude),
            longitude: Number(member.longitude),
            productType: production.product_type,
            quantity: production.quantity,
            unit: production.unit,
            address: [member.address, member.city, member.state].filter(Boolean).join(', '),
          });
        } else {
          const address = [member.address, member.city, member.state].filter(Boolean).join(', ');
          if (address) {
            setGeocoding(true);
            const g = await geocodeAddress(address);
            if (g) {
              await supabase.from('members').update({ latitude: g.lat, longitude: g.lng }).eq('id', member.id);
              collectionPoints.push({
                memberId: member.id,
                memberName: member.name,
                latitude: g.lat,
                longitude: g.lng,
                productType: production.product_type,
                quantity: production.quantity,
                unit: production.unit,
                address,
              });
            }
          }
        }
      }

      setPoints(collectionPoints);

      const all = [
        ...(orig ? [orig] : []),
        ...collectionPoints,
        ...(dest ? [dest] : []),
      ];
      if (all.length > 0) {
        const avgLat = all.reduce((s, p) => s + p.latitude, 0) / all.length;
        const avgLng = all.reduce((s, p) => s + p.longitude, 0) / all.length;
        setViewState({ latitude: avgLat, longitude: avgLng, zoom: 10 });
      }
    } catch (err) {
      console.error('Error fetching collection points:', err);
      toast({ title: 'Erro', description: 'Erro ao carregar pontos de coleta.', variant: 'destructive' });
    } finally {
      setLoading(false);
      setGeocoding(false);
    }
  }, [routeId, toast]);

  useEffect(() => {
    if (isOpen && routeId) {
      setOptimizedResult(null);
      fetchCollectionPoints();
    }
  }, [isOpen, routeId, fetchCollectionPoints]);

  const handleOptimize = async () => {
    if (points.length < 1) {
      toast({ title: 'Aviso', description: 'Adicione ao menos um ponto de coleta.' });
      return;
    }
    if (!MAPBOX_TOKEN) {
      toast({ title: 'Erro', description: 'Token Mapbox não configurado.', variant: 'destructive' });
      return;
    }

    setOptimizing(true);
    try {
      const seq: { latitude: number; longitude: number }[] = [];
      if (origin) seq.push(origin);
      seq.push(...points);
      if (destination) seq.push(destination);

      if (seq.length < 2) {
        toast({ title: 'Aviso', description: 'São necessários pelo menos 2 pontos.' });
        setOptimizing(false);
        return;
      }

      const coords = seq.map(p => `${p.longitude},${p.latitude}`).join(';');
      const params = new URLSearchParams({
        access_token: MAPBOX_TOKEN,
        geometries: 'geojson',
        overview: 'full',
      });
      if (origin && destination) {
        params.set('source', 'first');
        params.set('destination', 'last');
        params.set('roundtrip', 'false');
      } else {
        params.set('source', 'first');
        params.set('roundtrip', 'true');
      }

      const url = `https://api.mapbox.com/optimized-trips/v1/mapbox/driving/${coords}?${params}`;
      const res = await fetch(url);
      const data = await res.json();

      if (data.code !== 'Ok') throw new Error(data.message || 'Erro na API de otimização');

      const trip = data.trips[0];
      setOptimizedResult({
        distance: trip.distance,
        duration: trip.duration,
        geometry: trip.geometry,
        waypoints: data.waypoints,
      });
      toast({ title: 'Sucesso', description: 'Rota otimizada com sucesso!' });
    } catch (err: any) {
      console.error('Optimization error:', err);
      toast({ title: 'Erro', description: err.message || 'Erro ao otimizar rota.', variant: 'destructive' });
    } finally {
      setOptimizing(false);
    }
  };

  const formatDistance = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
  const formatDuration = (s: number) => {
    const h = Math.floor(s / 3600);
    const mn = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h}h ${mn}min` : `${mn}min`;
  };

  const getOrderedPoints = (): CollectionPoint[] => {
    if (!optimizedResult) return points;
    const offset = origin ? 1 : 0;
    return optimizedResult.waypoints
      .map((wp, originalIndex) => ({ wp, originalIndex }))
      .filter(({ originalIndex }) => {
        if (origin && originalIndex === 0) return false;
        if (destination && originalIndex === optimizedResult.waypoints.length - 1) return false;
        return true;
      })
      .map(({ wp, originalIndex }) => ({
        point: points[originalIndex - offset],
        order: wp.waypoint_index,
      }))
      .filter(x => x.point)
      .sort((a, b) => a.order - b.order)
      .map(x => x.point);
  };

  const handleDownloadPDF = async () => {
    if (!optimizedResult) return;
    setDownloading(true);

    try {
      const doc = new jsPDF();
      const orderedPoints = getOrderedPoints();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('ROTA OTIMIZADA DE COLETA', 105, 20, { align: 'center' });

      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      let y = 32;
      doc.text(`Rota: ${routeName}`, 20, y); y += 6;
      doc.text(`Distância Total: ${formatDistance(optimizedResult.distance)}`, 20, y); y += 6;
      doc.text(`Tempo Estimado: ${formatDuration(optimizedResult.duration)}`, 20, y); y += 6;
      if (origin) { doc.text(`Origem: ${origin.name}${origin.address ? ' — ' + origin.address : ''}`, 20, y); y += 6; }
      if (destination) { doc.text(`Destino: ${destination.name}${destination.address ? ' — ' + destination.address : ''}`, 20, y); y += 6; }
      doc.text(`Pontos de Coleta: ${orderedPoints.length}`, 20, y); y += 10;

      try {
        const coords = optimizedResult.geometry.coordinates as [number, number][];
        const step = Math.max(1, Math.floor(coords.length / 80));
        const simplified = coords.filter((_, i) => i % step === 0 || i === coords.length - 1);
        const parts: string[] = [];
        if (origin) parts.push(`pin-l-warehouse+16a34a(${origin.longitude.toFixed(4)},${origin.latitude.toFixed(4)})`);
        orderedPoints.forEach((p, i) => parts.push(`pin-s-${i + 1}+3b82f6(${p.longitude.toFixed(4)},${p.latitude.toFixed(4)})`));
        if (destination) parts.push(`pin-l-embassy+dc2626(${destination.longitude.toFixed(4)},${destination.latitude.toFixed(4)})`);
        const markers = parts.join(',');

        const staticUrl = `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/path-4+3b82f6-0.7(${encodeURIComponent(JSON.stringify({ type: 'LineString', coordinates: simplified }))}),${markers}/auto/800x400@2x?access_token=${MAPBOX_TOKEN}&padding=40`;

        const imgRes = await fetch(staticUrl);
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          const reader = new FileReader();
          const imgData = await new Promise<string>((resolve) => {
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
          doc.addImage(imgData, 'PNG', 15, y, 180, 90);
          y += 95;
        }
      } catch (mapErr) {
        console.warn('Could not generate static map:', mapErr);
        y += 4;
      }

      y += 5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('ORDEM DE COLETA', 20, y); y += 8;

      // Columns: Nº(10) | Produtor(55) | Endereço(55) | Produto(35) | Qtd(25)
      const C_N = 20, C_NAME = 30, C_ADDR = 85, C_PROD = 140, C_QTY = 175;
      const W_NAME = 53, W_ADDR = 53, W_PROD = 33;

      doc.setFontSize(9);
      doc.text('Nº', C_N, y);
      doc.text('Produtor', C_NAME, y);
      doc.text('Endereço', C_ADDR, y);
      doc.text('Produto', C_PROD, y);
      doc.text('Quantidade', C_QTY, y);
      y += 3;
      doc.line(20, y, 200, y); y += 5;

      doc.setFont('helvetica', 'normal');

      const drawRow = (num: string, name: string, addr: string, prod: string, qty: string) => {
        const nameLines = doc.splitTextToSize(name || '-', W_NAME);
        const addrLines = doc.splitTextToSize(addr || '-', W_ADDR);
        const prodLines = doc.splitTextToSize(prod || '-', W_PROD);
        const lineCount = Math.max(nameLines.length, addrLines.length, prodLines.length, 1);
        const rowH = lineCount * 4.5 + 2;
        if (y + rowH > 280) {
          doc.addPage(); y = 20;
          doc.setFont('helvetica', 'bold');
          doc.text('Nº', C_N, y); doc.text('Produtor', C_NAME, y); doc.text('Endereço', C_ADDR, y);
          doc.text('Produto', C_PROD, y); doc.text('Quantidade', C_QTY, y);
          y += 3; doc.line(20, y, 200, y); y += 5;
          doc.setFont('helvetica', 'normal');
        }
        doc.text(num, C_N, y);
        doc.text(nameLines, C_NAME, y);
        doc.text(addrLines, C_ADDR, y);
        doc.text(prodLines, C_PROD, y);
        doc.text(qty, C_QTY, y);
        y += rowH;
      };

      if (origin) drawRow('•', `ORIGEM: ${origin.name}`, origin.address, '-', '-');
      orderedPoints.forEach((p, idx) =>
        drawRow(`${idx + 1}`, p.memberName, p.address || '-', p.productType, `${p.quantity} ${p.unit}`)
      );
      if (destination) drawRow('•', `DESTINO: ${destination.name}`, destination.address, '-', '-');

      y += 12;
      if (y > 250) { doc.addPage(); y = 30; }
      doc.setFontSize(10);
      doc.text('_________________________', 20, y);
      doc.text('Assinatura do Motorista', 20, y + 8);
      doc.text('_________________________', 120, y);
      doc.text('Assinatura do Responsável', 120, y + 8);

      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(7);
        doc.setTextColor(120, 120, 120);
        doc.text(`Página ${i} de ${pageCount}`, 105, 290, { align: 'center' });
        doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 20, 290);
      }

      doc.save(`rota-otimizada-${routeName.replace(/\s+/g, '-').toLowerCase()}.pdf`);
      toast({ title: 'Sucesso', description: 'PDF da rota otimizada gerado!' });
    } catch (err) {
      console.error('PDF generation error:', err);
      toast({ title: 'Erro', description: 'Erro ao gerar PDF.', variant: 'destructive' });
    } finally {
      setDownloading(false);
    }
  };

  const routeLayer = {
    id: 'optimized-route',
    type: 'line' as const,
    paint: { 'line-color': '#3b82f6', 'line-width': 4, 'line-opacity': 0.8 },
  };

  const orderedForDisplay = getOrderedPoints();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Route className="h-5 w-5" />
            Otimização de Rota: {routeName}
          </DialogTitle>
        </DialogHeader>

        {!MAPBOX_TOKEN && (
          <div className="flex items-center gap-2 p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">
            <AlertTriangle className="h-5 w-5 flex-shrink-0" />
            <div>
              <p className="font-medium">Token Mapbox não configurado</p>
              <p className="text-sm">Adicione <code>VITE_MAPBOX_TOKEN</code> no arquivo .env.</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-2">{geocoding ? 'Geocodificando endereços...' : 'Carregando pontos...'}</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              {origin && (
                <Badge variant="outline" className="text-sm border-green-500 text-green-700">
                  <Building2 className="h-3 w-3 mr-1" /> Origem: {origin.name}
                </Badge>
              )}
              {destination && (
                <Badge variant="outline" className="text-sm border-red-500 text-red-700">
                  <Flag className="h-3 w-3 mr-1" /> Destino: {destination.name}
                </Badge>
              )}
              <Badge variant="outline" className="text-sm">
                <MapPin className="h-3 w-3 mr-1" />
                {points.length} pontos de coleta
              </Badge>
              {optimizedResult && (
                <>
                  <Badge variant="default" className="text-sm bg-primary">
                    <Ruler className="h-3 w-3 mr-1" />
                    {formatDistance(optimizedResult.distance)}
                  </Badge>
                  <Badge variant="default" className="text-sm bg-primary">
                    <Clock className="h-3 w-3 mr-1" />
                    {formatDuration(optimizedResult.duration)}
                  </Badge>
                </>
              )}
            </div>

            {MAPBOX_TOKEN && (
              <div className="h-[400px] rounded-lg overflow-hidden border">
                <Map
                  {...viewState}
                  onMove={evt => setViewState(evt.viewState)}
                  mapStyle="mapbox://styles/mapbox/streets-v12"
                  mapboxAccessToken={MAPBOX_TOKEN}
                  style={{ width: '100%', height: '100%' }}
                >
                  <NavigationControl position="top-right" />

                  {origin && (
                    <Marker longitude={origin.longitude} latitude={origin.latitude} anchor="bottom">
                      <div className="bg-green-600 text-white rounded-full w-8 h-8 flex items-center justify-center shadow-lg" title={`Origem: ${origin.name}`}>
                        <Building2 className="h-4 w-4" />
                      </div>
                    </Marker>
                  )}
                  {destination && (
                    <Marker longitude={destination.longitude} latitude={destination.latitude} anchor="bottom">
                      <div className="bg-red-600 text-white rounded-full w-8 h-8 flex items-center justify-center shadow-lg" title={`Destino: ${destination.name}`}>
                        <Flag className="h-4 w-4" />
                      </div>
                    </Marker>
                  )}
                  {orderedForDisplay.map((point, idx) => (
                    <Marker key={point.memberId} longitude={point.longitude} latitude={point.latitude} anchor="bottom">
                      <div className="flex flex-col items-center">
                        <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold shadow-lg">
                          {idx + 1}
                        </div>
                        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-primary" />
                      </div>
                    </Marker>
                  ))}

                  {optimizedResult?.geometry && (
                    <Source type="geojson" data={{ type: 'Feature', properties: {}, geometry: optimizedResult.geometry }}>
                      <Layer {...routeLayer} />
                    </Source>
                  )}
                </Map>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleOptimize} disabled={optimizing || points.length < 1 || !MAPBOX_TOKEN} className="flex-1">
                {optimizing ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Otimizando...</>
                ) : (
                  <><Route className="h-4 w-4 mr-2" /> Otimizar Rota</>
                )}
              </Button>
              {optimizedResult && (
                <Button onClick={handleDownloadPDF} disabled={downloading} variant="outline">
                  {downloading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Gerando PDF...</>
                  ) : (
                    <><Download className="h-4 w-4 mr-2" /> Baixar Rota Otimizada</>
                  )}
                </Button>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="font-medium text-sm text-muted-foreground">Sequência da Rota</h4>
              {origin && (
                <Card className="border-green-300 bg-green-50/50">
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className="bg-green-600 text-white rounded-full w-7 h-7 flex items-center justify-center flex-shrink-0">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm">Origem: {origin.name}</p>
                      <p className="text-xs text-muted-foreground">{origin.address}</p>
                    </div>
                  </CardContent>
                </Card>
              )}
              {orderedForDisplay.map((point, idx) => (
                <Card key={point.memberId} className="border">
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className="bg-primary text-primary-foreground rounded-full w-7 h-7 flex items-center justify-center text-sm font-bold flex-shrink-0">
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm">{point.memberName}</p>
                      <p className="text-xs text-muted-foreground">
                        {point.productType} — {point.quantity} {point.unit}
                      </p>
                      {point.address && (
                        <p className="text-xs text-muted-foreground">{point.address}</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {destination && (
                <Card className="border-red-300 bg-red-50/50">
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className="bg-red-600 text-white rounded-full w-7 h-7 flex items-center justify-center flex-shrink-0">
                      <Flag className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm">Destino: {destination.name}</p>
                      <p className="text-xs text-muted-foreground">{destination.address}</p>
                    </div>
                  </CardContent>
                </Card>
              )}
              {points.length === 0 && !origin && !destination && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Nenhum ponto de coleta encontrado. Cadastre endereços/coordenadas nos membros ou defina centros de distribuição.
                </p>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RouteMapOptimizer;
