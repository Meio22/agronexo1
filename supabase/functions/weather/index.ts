import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'

type JsonPayload = Record<string, unknown>

const json = (data: JsonPayload, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const unavailable = (reason: string, details?: JsonPayload) =>
  json({ unavailable: true, reason, ...(details ?? {}) })

const readBody = async (req: Request) => {
  try {
    return await req.json()
  } catch {
    return {}
  }
}

const normalizeState = (value: unknown) => {
  if (typeof value !== 'string') return ''
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 2)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const apiKey = Deno.env.get('OPENWEATHER_API_KEY')
    if (!apiKey) {
      console.error('OPENWEATHER_API_KEY não configurada')
      return unavailable('missing_api_key')
    }

    const body = await readBody(req)
    const city = typeof body?.city === 'string' ? body.city.trim().slice(0, 100) : ''
    const state = normalizeState(body?.state)

    if (!city) return unavailable('missing_city')

    // Geocoding: tenta cidade+UF, depois só a cidade
    const queries = Array.from(
      new Set([
        [city, state, 'BR'].filter(Boolean).join(','),
        [city, state].filter(Boolean).join(','),
        `${city},BR`,
        city,
      ].filter(Boolean)),
    )
    let coords: { lat: number; lon: number; name: string } | null = null

    for (const q of queries) {
      let geoRes: Response
      try {
        geoRes = await fetch(
          `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(q)}&limit=1&appid=${apiKey}`,
        )
      } catch (error) {
        console.error('OpenWeather geo network error', error)
        continue
      }

      if (!geoRes.ok) {
        const text = await geoRes.text()
        console.error('OpenWeather geo error', geoRes.status, text)
        if (geoRes.status === 401) return unavailable('invalid_api_key')
        if (geoRes.status === 429) return unavailable('rate_limited')
        continue
      }

      const geo = await geoRes.json()
      if (Array.isArray(geo) && geo.length > 0) {
        coords = { lat: geo[0].lat, lon: geo[0].lon, name: geo[0].local_names?.pt ?? geo[0].name ?? city }
        break
      }
    }

    if (!coords) {
      console.warn('Cidade não encontrada no geocoding:', city, state)
      return unavailable('city_not_found')
    }

    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${coords.lat}&lon=${coords.lon}&units=metric&lang=pt_br&appid=${apiKey}`

    let res: Response
    try {
      res = await fetch(url)
    } catch (error) {
      console.error('OpenWeather network error', error)
      return unavailable('network_error')
    }

    if (!res.ok) {
      const text = await res.text()
      console.error('OpenWeather error', res.status, text)
      if (res.status === 401) return unavailable('invalid_api_key')
      if (res.status === 429) return unavailable('rate_limited')
      return unavailable('weather_error')
    }

    const data = await res.json()
    const description: string = data?.weather?.[0]?.description ?? ''

    return json({
      temp: Math.round(data?.main?.temp ?? 0),
      description: description.charAt(0).toUpperCase() + description.slice(1),
      icon: data?.weather?.[0]?.icon ?? '01d',
      city: coords.name,
    })
  } catch (e) {
    console.error('weather function error', e)
    return unavailable('internal_error')
  }
})
