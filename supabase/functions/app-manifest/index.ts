import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { buildAppManifest } from "./manifest.ts";

// Public, read-only: returns only org name/slug/logo as a web app manifest.
const ALLOWED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*(institutomeio\.app\.br|lovable\.app|lovableproject\.com)$|^http:\/\/localhost(:\d+)?$/;

const notFound = () => new Response(JSON.stringify({ error: "not_found" }), {
  status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const url = new URL(req.url);
  const slug = (url.searchParams.get("slug") || "").trim().toLowerCase();
  const kind = url.searchParams.get("kind");
  const origin = (url.searchParams.get("origin") || "").replace(/\/$/, "");
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) return notFound();
  if (kind !== "cliente" && kind !== "cooperado") return notFound();
  if (!ALLOWED_ORIGIN.test(origin)) return notFound();

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: org } = await supabase.from("organizations")
    .select("name, slug, logo_url, is_active, app_display_name").eq("slug", slug).maybeSingle();
  if (!org || org.is_active === false) return notFound();

  const manifest = buildAppManifest(kind, org, origin);
  return new Response(JSON.stringify(manifest), {
    headers: { ...corsHeaders, "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
});
