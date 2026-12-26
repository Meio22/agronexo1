import React, { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MapPin, RefreshCw, Loader2, RotateCcw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Member } from '@/types';
import { toast } from 'sonner';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || 'pk.eyJ1IjoiY2ljbG91MjAyNCIsImEiOiJjbTUwMTIyOHMxMHZrMnhwbTJobXJubzRpIn0.41S41Hx5oM1YpV7NQ7m0Uw';

const STATE_ABBREV_TO_FULL: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas',
  BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo',
  GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná',
  PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina',
  SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

const STATE_CENTER: Record<string, [number, number]> = {
  AC: [-70.47, -9.97], AL: [-36.62, -9.57], AP: [-51.07, 1.41], AM: [-63.02, -3.42],
  BA: [-41.70, -12.97], CE: [-39.32, -5.20], DF: [-47.93, -15.78], ES: [-40.31, -19.18],
  GO: [-49.64, -15.93], MA: [-45.27, -5.42], MT: [-55.91, -12.64], MS: [-54.79, -20.51],
  MG: [-44.38, -18.51], PA: [-52.30, -3.42], PB: [-36.62, -7.24], PR: [-51.46, -24.89],
  PE: [-37.27, -8.28], PI: [-42.68, -7.72], RJ: [-43.17, -22.91], RN: [-36.51, -5.79],
  RS: [-53.21, -29.75], RO: [-63.58, -10.83], RR: [-61.39, 2.74], SC: [-49.38, -27.24],
  SP: [-48.55, -22.19], SE: [-37.07, -10.57], TO: [-48.33, -10.18],
};

interface MembersMapProps {
  members: Member[];
  onRefresh: () => void;
}

const MembersMap = ({ members, onRefresh }: MembersMapProps) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [geocodeProgress, setGeocodeProgress] = useState({ done: 0, total: 0 });

  const membersWithCoords = members.filter(m => m.latitude && m.longitude);
  const membersWithoutCoords = members.filter(m => !m.latitude && !m.longitude);
  const membersWithAddress = membersWithoutCoords.filter(m => m.city || m.street);

  useEffect(() => {
    if (!mapContainer.current || !MAPBOX_TOKEN) return;

    mapboxgl.accessToken = MAPBOX_TOKEN;
    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [-47.9292, -15.7801],
      zoom: 4,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), 'top-right');

    return () => {
      map.current?.remove();
    };
  }, []);

  useEffect(() => {
    if (!map.current) return;

    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    const bounds = new mapboxgl.LngLatBounds();
    let hasPoints = false;

    membersWithCoords.forEach(member => {
      const popup = new mapboxgl.Popup({ offset: 25 }).setHTML(`
        <div style="font-family: sans-serif; min-width: 150px;">
          <strong>${member.name}</strong><br/>
          ${member.phone ? `📱 ${member.phone}<br/>` : ''}
          ${member.city ? `📍 ${member.city}${member.state ? ' - ' + member.state : ''}<br/>` : ''}
          ${member.communities?.name ? `🏘️ ${member.communities.name}<br/>` : ''}
        </div>
      `);

      const marker = new mapboxgl.Marker({ color: '#16a34a' })
        .setLngLat([member.longitude!, member.latitude!])
        .setPopup(popup)
        .addTo(map.current!);

      markersRef.current.push(marker);
      bounds.extend([member.longitude!, member.latitude!]);
      hasPoints = true;
    });

    if (hasPoints) {
      map.current.fitBounds(bounds, { padding: 60, maxZoom: 12 });
    }
  }, [membersWithCoords]);

  const getFullStateName = (abbrev: string | undefined): string | undefined => {
    if (!abbrev) return undefined;
    const upper = abbrev.toUpperCase().trim();
    return STATE_ABBREV_TO_FULL[upper] || abbrev;
  };

  const getStateProximity = (state: string | undefined): string | undefined => {
    if (!state) return undefined;
    const upper = state.toUpperCase().trim();
    const center = STATE_CENTER[upper];
    if (center) return `${center[0]},${center[1]}`;
    return undefined;
  };

  const validateStateInResult = (feature: any, expectedState: string | undefined): boolean => {
    if (!expectedState) return true;
    const fullName = getFullStateName(expectedState);
    if (!fullName) return true;

    const context = feature.context || [];
    for (const c of context) {
      if (c.id && c.id.startsWith('region')) {
        const regionText = (c.text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const expected = fullName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (regionText.includes(expected) || expected.includes(regionText)) {
          return true;
        }
        return false;
      }
    }
    return true; // no region context, accept
  };

  const geocodeOne = async (member: Member): Promise<boolean> => {
    const fullState = getFullStateName(member.state);
    const proximity = getStateProximity(member.state);

    // Strategy 1: full address
    const parts = [member.street, member.number, member.neighborhood, member.city, fullState].filter(Boolean);
    const address = parts.join(', ') + ', Brasil';

    const proximityParam = proximity ? `&proximity=${proximity}` : '';

    try {
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(address)}.json?access_token=${MAPBOX_TOKEN}&country=BR&limit=3${proximityParam}`
      );
      const data = await res.json();

      if (data.features && data.features.length > 0) {
        // Find first result that matches the expected state
        const validFeature = data.features.find((f: any) => validateStateInResult(f, member.state));
        if (validFeature) {
          const [lng, lat] = validFeature.center;
          await supabase
            .from('members')
            .update({ latitude: lat, longitude: lng } as any)
            .eq('id', member.id);
          return true;
        }
      }

      // Strategy 2: just city + state
      if (member.city) {
        const fallback = `${member.city}, ${fullState}, Brasil`;
        const res2 = await fetch(
          `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(fallback)}.json?access_token=${MAPBOX_TOKEN}&country=BR&limit=3${proximityParam}`
        );
        const data2 = await res2.json();

        if (data2.features && data2.features.length > 0) {
          const validFeature = data2.features.find((f: any) => validateStateInResult(f, member.state));
          if (validFeature) {
            const [lng, lat] = validFeature.center;
            await supabase
              .from('members')
              .update({ latitude: lat, longitude: lng } as any)
              .eq('id', member.id);
            return true;
          }
        }
      }
    } catch (err) {
      console.error(`Erro geocodificando ${member.name}:`, err);
    }

    return false;
  };

  const geocodePending = async () => {
    if (!MAPBOX_TOKEN) {
      toast.error('Token Mapbox não configurado');
      return;
    }

    const toGeocode = membersWithAddress;
    if (toGeocode.length === 0) {
      toast.info('Nenhum membro com endereço para geocodificar');
      return;
    }

    setIsGeocoding(true);
    setGeocodeProgress({ done: 0, total: toGeocode.length });
    let successCount = 0;

    for (let i = 0; i < toGeocode.length; i++) {
      const ok = await geocodeOne(toGeocode[i]);
      if (ok) successCount++;
      setGeocodeProgress({ done: i + 1, total: toGeocode.length });
      if (i < toGeocode.length - 1) {
        await new Promise(r => setTimeout(r, 250));
      }
    }

    setIsGeocoding(false);
    toast.success(`${successCount} de ${toGeocode.length} membros geocodificados`);
    onRefresh();
  };

  const reGeocodeAll = async () => {
    if (!MAPBOX_TOKEN) {
      toast.error('Token Mapbox não configurado');
      return;
    }

    const toGeocode = membersWithCoords.filter(m => m.city || m.street);
    if (toGeocode.length === 0) {
      toast.info('Nenhum membro para re-geocodificar');
      return;
    }

    // Clear existing coords first
    for (const m of toGeocode) {
      await supabase.from('members').update({ latitude: null, longitude: null } as any).eq('id', m.id);
    }

    setIsGeocoding(true);
    setGeocodeProgress({ done: 0, total: toGeocode.length });
    let successCount = 0;

    for (let i = 0; i < toGeocode.length; i++) {
      const ok = await geocodeOne(toGeocode[i]);
      if (ok) successCount++;
      setGeocodeProgress({ done: i + 1, total: toGeocode.length });
      if (i < toGeocode.length - 1) {
        await new Promise(r => setTimeout(r, 250));
      }
    }

    setIsGeocoding(false);
    toast.success(`${successCount} de ${toGeocode.length} membros re-geocodificados`);
    onRefresh();
  };

  if (!MAPBOX_TOKEN) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <MapPin className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <p className="text-muted-foreground">Token Mapbox não configurado. Adicione <code>VITE_MAPBOX_TOKEN</code> no arquivo .env</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="secondary" className="text-sm">
          <MapPin className="h-3 w-3 mr-1" />
          {membersWithCoords.length} no mapa
        </Badge>
        <Badge variant="outline" className="text-sm">
          {membersWithoutCoords.length} sem coordenadas
        </Badge>
        {membersWithAddress.length > 0 && (
          <Button
            size="sm"
            onClick={geocodePending}
            disabled={isGeocoding}
          >
            {isGeocoding ? (
              <>
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                {geocodeProgress.done}/{geocodeProgress.total}
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 mr-1" />
                Geocodificar Pendentes ({membersWithAddress.length})
              </>
            )}
          </Button>
        )}
        {membersWithCoords.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={reGeocodeAll}
            disabled={isGeocoding}
          >
            <RotateCcw className="h-4 w-4 mr-1" />
            Re-geocodificar Todos
          </Button>
        )}
      </div>

      <div ref={mapContainer} className="w-full h-[500px] rounded-lg border" />
    </div>
  );
};

export default MembersMap;
