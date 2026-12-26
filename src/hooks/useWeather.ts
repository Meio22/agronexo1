import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganization } from '@/contexts/OrganizationContext';

export interface WeatherData {
  temp: number;
  description: string;
  icon: string;
  city: string;
}

const CACHE_KEY = 'agroconecta_weather_v1';

export function useWeather() {
  const { currentOrganization } = useOrganization();
  const city = (currentOrganization as any)?.city?.trim() || '';
  const state = (currentOrganization as any)?.state?.trim() || '';
  const [weather, setWeather] = useState<WeatherData | null>(null);

  useEffect(() => {
    if (!city) {
      setWeather(null);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const cacheId = `${city}|${state}`;

    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached?.date === today && cached?.id === cacheId && cached?.data) {
          setWeather(cached.data as WeatherData);
          return;
        }
      }
    } catch {
      // cache inválido, ignora
    }

    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke('weather', {
          body: { city, state },
        });
        if (cancelled) return;
        if (error || !data || (data as any).error || (data as any).unavailable) {
          setWeather(null);
          return;
        }
        setWeather(data as WeatherData);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ date: today, id: cacheId, data }));
        } catch {
          // storage cheio, ignora
        }
      } catch (error) {
        console.warn('Weather unavailable', error);
        if (cancelled) return;
        setWeather(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [city, state]);

  return weather;
}
