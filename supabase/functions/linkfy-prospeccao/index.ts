import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkLimit } from "../_shared/usage.ts";
import { callerHasOrg } from "../_shared/callerAuth.ts";
import { corpoBusca, CREDITOS_POR_BUSCA, erroLinkfy, lerLocais, LINKFY_LOCAIS, nomeDoLugar, RESULTADOS_POR_BUSCA } from "../_shared/linkfy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_PAGES = 25;
const MAX_COORD_PAGES = 3;

const STATE_NAMES: Record<string, string> = {
  AC: "acre",
  AL: "alagoas",
  AP: "amapa",
  AM: "amazonas",
  BA: "bahia",
  CE: "ceara",
  DF: "distrito federal",
  ES: "espirito santo",
  GO: "goias",
  MA: "maranhao",
  MT: "mato grosso",
  MS: "mato grosso do sul",
  MG: "minas gerais",
  PA: "para",
  PB: "paraiba",
  PR: "parana",
  PE: "pernambuco",
  PI: "piaui",
  RJ: "rio de janeiro",
  RN: "rio grande do norte",
  RS: "rio grande do sul",
  RO: "rondonia",
  RR: "roraima",
  SC: "santa catarina",
  SP: "sao paulo",
  SE: "sergipe",
  TO: "tocantins",
};

const normalizeText = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const toNumber = (value: unknown) => {
  const parsed = typeof value === "string" ? Number(value) : value;
  return isFiniteNumber(parsed) ? parsed : null;
};

const hasCoordinates = (latitude?: unknown, longitude?: unknown) =>
  toNumber(latitude) !== null && toNumber(longitude) !== null;

const getSearchZoom = (neighborhood?: string, city?: string, state?: string) => {
  if (normalizeText(neighborhood)) return 14;
  return 14;
};

const getMaxDistanceKm = (neighborhood?: string, city?: string, state?: string) => {
  if (normalizeText(neighborhood)) return 8;
  if (normalizeText(city)) return 30;
  if (normalizeText(state)) return 120;
  return 9999;
};

const getPlaceCoordinates = (place: any) => {
  const lat = toNumber(place?.location?.lat ?? place?.latitude ?? place?.lat);
  const lng = toNumber(place?.location?.lng ?? place?.location?.lon ?? place?.longitude ?? place?.lng ?? place?.lon);
  return lat !== null && lng !== null ? { lat, lng } : null;
};

const degToRad = (value: number) => (value * Math.PI) / 180;

const haversineDistanceKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const earthRadiusKm = 6371;
  const dLat = degToRad(lat2 - lat1);
  const dLng = degToRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(degToRad(lat1)) * Math.cos(degToRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const placeText = (place: any) =>
  normalizeText([
    place?.name,
    place?.address,
    place?.formatted_address,
    place?.full_address,
    place?.city,
    place?.state,
    place?.description,
  ].filter(Boolean).join(" | "));

const stateMatches = (haystack: string, state?: string) => {
  const normalizedState = normalizeText(state).toUpperCase();
  if (!normalizedState) return true;
  const stateName = STATE_NAMES[normalizedState];
  return haystack.includes(normalizedState.toLowerCase()) || (stateName ? haystack.includes(stateName) : false);
};

const cityMatches = (haystack: string, city?: string) => {
  const normalizedCity = normalizeText(city);
  return !normalizedCity || haystack.includes(normalizedCity);
};

const neighborhoodMatches = (haystack: string, neighborhood?: string) => {
  const normalizedNeighborhood = normalizeText(neighborhood);
  return !!normalizedNeighborhood && haystack.includes(normalizedNeighborhood);
};

const dedupePlaces = (places: any[]) => {
  const seen = new Set<string>();
  return places.filter((place) => {
    const key = normalizeText(`${place?.name ?? ""}|${place?.address ?? place?.formatted_address ?? place?.full_address ?? ""}`);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const rankAndFilterPlaces = ({
  places,
  city,
  state,
  neighborhood,
  latitude,
  longitude,
}: {
  places: any[];
  city?: string;
  state?: string;
  neighborhood?: string;
  latitude?: number | null;
  longitude?: number | null;
}) => {
  const maxDistanceKm = getMaxDistanceKm(neighborhood, city, state);
  const requiresCityMatch = !!normalizeText(city);
  const requiresStateMatch = !!normalizeText(state);

  const scored = dedupePlaces(places)
    .map((place) => {
      const haystack = placeText(place);
      const coords = getPlaceCoordinates(place);
      const distanceKm =
        coords && latitude !== null && longitude !== null
          ? haversineDistanceKm(latitude, longitude, coords.lat, coords.lng)
          : null;

      const matchesCity = cityMatches(haystack, city);
      const matchesState = stateMatches(haystack, state);
      const matchesNeighborhood = neighborhoodMatches(haystack, neighborhood);

      let score = 0;
      if (matchesNeighborhood) score += 80;
      if (matchesCity) score += 50;
      if (matchesState) score += 25;
      if (distanceKm !== null) score += Math.max(0, 30 - Math.min(distanceKm, 30));

      return {
        place: { ...place, distance_km: distanceKm !== null ? Number(distanceKm.toFixed(2)) : null },
        matchesCity,
        matchesState,
        matchesNeighborhood,
        distanceKm,
        score,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.distanceKm === null && b.distanceKm === null) return 0;
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });

  const strictMatches = scored.filter((item) => {
    if (requiresStateMatch && !item.matchesState) return false;
    if (requiresCityMatch && !item.matchesCity) return false;
    if (item.distanceKm !== null && item.distanceKm > maxDistanceKm) return false;
    return true;
  });

  const exactNeighborhood = scored.filter((item) => item.matchesNeighborhood && item.matchesCity && item.matchesState);
  const exactCity = scored.filter(
    (item) => item.matchesCity && item.matchesState && (item.distanceKm === null || item.distanceKm <= maxDistanceKm),
  );
  const nearbyInState = scored.filter(
    (item) => item.matchesState && (item.distanceKm === null || item.distanceKm <= maxDistanceKm),
  );
  const nearbyOnly = scored.filter((item) => item.distanceKm !== null && item.distanceKm <= maxDistanceKm);

  const bestGroup = strictMatches.length
    ? (exactNeighborhood.length
        ? exactNeighborhood
        : exactCity.length
          ? exactCity
          : strictMatches)
    : requiresCityMatch || requiresStateMatch
      ? []
      : nearbyInState.length
        ? nearbyInState
        : nearbyOnly;

  return bestGroup.map((item) => item.place);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { organization_id, query, city, state, neighborhood, latitude: rawLatitude, longitude: rawLongitude, page: rawPage, max_pages: rawMaxPages } = await req.json();
    if (!(await callerHasOrg(req, organization_id))) {
      return new Response(JSON.stringify({ success: false, error: "Sem acesso a esta organização" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const startPage = Number.isInteger(rawPage) && rawPage >= 0 && rawPage < 25 ? rawPage : 0;
    const maxPagesReq = Number.isInteger(rawMaxPages) && rawMaxPages > 0 ? rawMaxPages : null;

    if (!organization_id || !query) {
      return new Response(JSON.stringify({ error: "organization_id e query são obrigatórios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const latitude = toNumber(rawLatitude);
    const longitude = toNumber(rawLongitude);
    const hasCoords = hasCoordinates(latitude, longitude);
    const zoom = getSearchZoom(neighborhood, city, state);
    const locationText = nomeDoLugar(neighborhood, city, state);

    const linkfyApiToken = Deno.env.get("LINKFY_API_TOKEN");
    if (!linkfyApiToken) {
      return new Response(JSON.stringify({ error: "A busca ainda não foi configurada: falta o secret LINKFY_API_TOKEN no Supabase." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const bloqueio = await checkLimit(supabase, organization_id, "linkfy", 2);
    if (bloqueio) return new Response(JSON.stringify({ error: bloqueio }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const mesRef = new Date().toISOString().slice(0, 7);
    let { data: credits } = await supabase
      .from("prospeccao_credits")
      .select("*")
      .eq("organization_id", organization_id)
      .eq("mes_referencia", mesRef)
      .maybeSingle();

    if (!credits) {
      const { data: newCredits } = await supabase
        .from("prospeccao_credits")
        .insert({ organization_id, mes_referencia: mesRef, creditos_total: 100, creditos_usados: 0 })
        .select()
        .single();
      credits = newCredits;
    }

    const creditosDisponiveis = (credits?.creditos_total || 0) - (credits?.creditos_usados || 0);
    if (creditosDisponiveis < 2) {
      return new Response(JSON.stringify({ error: "Créditos de prospecção esgotados para este mês" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allPlaces: any[] = [];
    let currentPage = startPage;
    let pagesConsumed = 0;
    let previousRelevantCount = 0;
    let stagnantPages = 0;
    const pageLimit = maxPagesReq ? Math.min(MAX_PAGES, startPage + maxPagesReq) : (hasCoords ? Math.min(MAX_PAGES, MAX_COORD_PAGES) : MAX_PAGES);

    while (currentPage < pageLimit) {
      if (creditosDisponiveis < (pagesConsumed + 1) * CREDITOS_POR_BUSCA) break;

      const body = corpoBusca({ query, page: currentPage, location: locationText, latitude, longitude, zoom });
      console.log(`📞 Página ${currentPage}... Body:`, JSON.stringify(body));

      let falha: string | null = null;
      let places: any[] = [];
      try {
        const response = await fetch(LINKFY_LOCAIS, {
          method: "POST",
          headers: { "Content-Type": "application/json", "api-token": linkfyApiToken },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) {
          console.error(`❌ Linkfy Error (page ${currentPage}):`, response.status, (await response.text()).slice(0, 500));
          falha = erroLinkfy(response.status);
        } else {
          const data = await response.json();
          const lista = lerLocais(data);
          if (lista) places = lista;
          else {
            console.error("❌ Linkfy: formato desconhecido. Campos:", Object.keys(data ?? {}).join(", "));
            falha = "O Linkfy respondeu num formato que o sistema não conhece. Avise o suporte.";
          }
        }
      } catch (e) {
        console.error("❌ Linkfy sem resposta:", e instanceof Error ? e.message : e);
        falha = "O Linkfy não respondeu. Tente de novo em instantes.";
      }
      if (falha) {
        // Com páginas anteriores já lidas, elas são aproveitadas
        if (currentPage === startPage) return new Response(JSON.stringify({ error: falha }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        break;
      }

      console.log(`✅ Página ${currentPage}: ${places.length} resultados`);
      pagesConsumed++;

      if (places.length === 0) break;

      allPlaces.push(...places);

      if (hasCoords && latitude !== null && longitude !== null) {
        const relevantResults = rankAndFilterPlaces({
          places: allPlaces,
          city,
          state,
          neighborhood,
          latitude,
          longitude,
        });

        console.log(`🎯 Relevantes até página ${currentPage}: ${relevantResults.length}`);

        if (relevantResults.length === previousRelevantCount) {
          stagnantPages += 1;
        } else {
          stagnantPages = 0;
          previousRelevantCount = relevantResults.length;
        }

        if (relevantResults.length >= 30 || stagnantPages >= 1 || places.length < RESULTADOS_POR_BUSCA) break;
      } else if (places.length < RESULTADOS_POR_BUSCA) {
        break;
      }

      currentPage++;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    const ranked = rankAndFilterPlaces({
      places: allPlaces,
      city,
      state,
      neighborhood,
      latitude,
      longitude,
    });

    const finalResults = maxPagesReq ? ranked.slice(0, 20 * maxPagesReq) : ranked;
    console.log(`🏁 Total bruto: ${allPlaces.length} | relevantes: ${finalResults.length} | páginas: ${pagesConsumed}`);

    const creditosConsumidos = pagesConsumed * CREDITOS_POR_BUSCA;
    if (credits) {
      await supabase
        .from("prospeccao_credits")
        .update({ creditos_usados: (credits.creditos_usados || 0) + creditosConsumidos })
        .eq("id", credits.id);
    }

    return new Response(JSON.stringify({
      results: finalResults,
      paginas_consultadas: pagesConsumed,
      creditos_consumidos: creditosConsumidos,
      creditos_restantes: creditosDisponiveis - creditosConsumidos,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Erro interno" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
