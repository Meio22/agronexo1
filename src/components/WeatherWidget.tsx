import { Cloud, CloudRain, CloudSun, Snowflake, Sun, CloudLightning, CloudFog } from 'lucide-react';
import { useWeather } from '@/hooks/useWeather';

function iconFor(code: string) {
  const c = code.slice(0, 2);
  switch (c) {
    case '01':
      return Sun;
    case '02':
      return CloudSun;
    case '03':
    case '04':
      return Cloud;
    case '09':
    case '10':
      return CloudRain;
    case '11':
      return CloudLightning;
    case '13':
      return Snowflake;
    default:
      return CloudFog;
  }
}

export function WeatherWidget() {
  const weather = useWeather();
  if (!weather) return null;

  const Icon = iconFor(weather.icon);

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground" title={`${weather.description} em ${weather.city}`}>
      <Icon className="h-4 w-4 shrink-0" />
      <span className="font-medium text-foreground">{weather.temp}°C</span>
      <span className="hidden md:inline truncate max-w-[220px]">
        · {weather.description} · {weather.city}
      </span>
    </div>
  );
}

export default WeatherWidget;
