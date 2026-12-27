import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-member-token",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function hmac(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyToken(token: string): Promise<{ memberId: string; organizationId: string } | null> {
  try {
    const decoded = atob(token);
    const parts = decoded.split(".");
    if (parts.length !== 4) return null;
    const [memberId, organizationId, expStr, sig] = parts;
    const valid = await hmac(`${memberId}.${organizationId}.${expStr}`);
    if (sig !== valid) return null;
    if (Date.now() > Number(expStr)) return null;
    return { memberId, organizationId };
  } catch {
    return null;
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const hojeBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const token = req.headers.get("x-member-token") || "";
  const session = await verifyToken(token);
  if (!session) return json({ error: "Não autorizado" }, 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const url = new URL(req.url);
  const path = url.searchParams.get("path") || "";
  const method = req.method;

  try {
    // ------ ME ------
    if (path === "me" && method === "GET") {
      const { data: member } = await supabase
        .from("members")
        .select("id, name, cpf, photo_url, whatsapp, email, registration_number, member_type, organization_id, caf_dap_number, member_since, status")
        .eq("id", session.memberId).maybeSingle();
      const { data: org } = await supabase
        .from("organizations").select("id, name, logo_url, org_type").eq("id", session.organizationId).maybeSingle();
      return json({ member, organization: org });
    }

    // ------ PRODUCTIONS ------
    if (path === "productions" && method === "GET") {
      const { data } = await supabase
        .from("member_production")
        .select("*")
        .eq("member_id", session.memberId)
        .order("production_date", { ascending: false });
      return json({ productions: data || [] });
    }
    if (path === "productions" && method === "POST") {
      const body = await req.json();
      const { product_type, quantity, unit, production_date, notes, is_organic } = body;
      if (!product_type || !quantity || !production_date) return json({ error: "Campos obrigatórios faltando" }, 400);
      const { data, error } = await supabase.from("member_production").insert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        product_type, quantity: Number(quantity),
        unit: unit || "kg",
        production_date,
        notes: notes || null,
        is_organic: !!is_organic,
        status: "available",
      }).select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ production: data });
    }
    if (path === "productions" && method === "PATCH") {
      const body = await req.json();
      const id = body.id;
      const { data: existing } = await supabase.from("member_production").select("status, member_id").eq("id", id).maybeSingle();
      if (!existing || existing.member_id !== session.memberId) return json({ error: "Não encontrado" }, 404);
      if (existing.status !== "available") return json({ error: "Produção já processada" }, 400);
      const { quantity, unit, production_date, notes, product_type, is_organic } = body;
      const { data, error } = await supabase.from("member_production").update({
        ...(quantity !== undefined && { quantity: Number(quantity) }),
        ...(unit && { unit }),
        ...(production_date && { production_date }),
        ...(notes !== undefined && { notes }),
        ...(product_type && { product_type }),
        ...(is_organic !== undefined && { is_organic }),
      }).eq("id", id).select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ production: data });
    }
    if (path === "productions" && method === "DELETE") {
      const body = await req.json();
      const id = body.id;
      const { data: existing } = await supabase.from("member_production").select("status, member_id").eq("id", id).maybeSingle();
      if (!existing || existing.member_id !== session.memberId) return json({ error: "Não encontrado" }, 404);
      if (existing.status !== "available") return json({ error: "Produção já processada" }, 400);
      await supabase.from("member_production").delete().eq("id", id);
      return json({ ok: true });
    }

    // ------ CONTRACTS ------
    if (path === "contracts" && method === "GET") {
      const { data: links, error } = await supabase
        .from("contract_product_members")
        .select("id, contract_product_member_months(mes, quantity), contract_products!inner(id, product_type, quantity, used_quantity, unit, contracts!inner(id, name, forma, numero, start_date, end_date, is_active, delivered_at, cliente:cliente_id(nome)))")
        .eq("member_id", session.memberId);
      if (error) throw error;
      const visiveis = (links || []).filter((l: any) => l.contract_products.contracts.is_active || l.contract_products.contracts.delivered_at);
      return json({ contracts: visiveis });
    }

    // ------ PLAN ------
    if (path === "plan" && method === "GET") {
      const year = Number(url.searchParams.get("year") || new Date().getFullYear());
      const { data } = await supabase
        .from("member_production_plan")
        .select("*")
        .eq("member_id", session.memberId)
        .eq("year", year)
        .order("product_type");
      return json({ plan: data || [], year });
    }
    if (path === "plan" && method === "POST") {
      const body = await req.json();
      const { product_type, year, month, estimated_quantity, unit, notes } = body;
      if (!product_type || !year || !month) return json({ error: "Dados inválidos" }, 400);
      const { data, error } = await supabase.from("member_production_plan").upsert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        product_type, year: Number(year), month: Number(month),
        estimated_quantity: Number(estimated_quantity || 0),
        unit: unit || "kg",
        notes: notes || null,
      }, { onConflict: "member_id,product_type,year,month" }).select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ entry: data });
    }
    if (path === "plan" && method === "DELETE") {
      const body = await req.json();
      const { product_type, year } = body;
      if (!product_type || !year) return json({ error: "Dados inválidos" }, 400);
      await supabase.from("member_production_plan")
        .delete()
        .eq("member_id", session.memberId)
        .eq("product_type", product_type)
        .eq("year", year);
      return json({ ok: true });
    }

    // ------ DOCUMENTS ------
    if (path === "documents" && method === "GET") {
      const { data: docs } = await supabase
        .from("member_documents")
        .select("*")
        .eq("member_id", session.memberId)
        .order("created_at", { ascending: false });
      // Generate signed URLs
      const enriched = await Promise.all((docs || []).map(async (d: any) => {
        let signed_url: string | null = null;
        if (d.file_path) {
          const { data: s } = await supabase.storage.from("member-documents").createSignedUrl(d.file_path, 60 * 60);
          signed_url = s?.signedUrl || null;
        }
        return { ...d, signed_url };
      }));
      return json({ documents: enriched });
    }

    // ------ PROFILE (cadastro completo) ------
    if (path === "profile" && method === "GET") {
      const { data: member } = await supabase
        .from("members")
        .select("*")
        .eq("id", session.memberId).maybeSingle();
      const { data: spouse } = await supabase
        .from("member_spouses").select("*").eq("member_id", session.memberId).maybeSingle();
      const { data: dependents } = await supabase
        .from("member_dependents").select("*").eq("member_id", session.memberId).order("name");
      const { data: land } = await supabase
        .from("land_information").select("*").eq("member_id", session.memberId).maybeSingle();
      const { data: pending } = await supabase
        .from("member_profile_updates").select("*")
        .eq("member_id", session.memberId).eq("status", "pendente")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      return json({ member, spouse, dependents: dependents || [], land, pending: pending || null });
    }

    if (path === "profile" && method === "POST") {
      const body = await req.json().catch(() => ({}));
      const str = (v: unknown, max = 255) => {
        if (v === undefined || v === null) return null;
        const t = String(v).trim();
        if (!t) return null;
        return t.slice(0, max);
      };
      const num = (v: unknown) => {
        if (v === undefined || v === null || String(v).trim() === "") return null;
        const n = Number(String(v).replace(",", "."));
        return isFinite(n) ? n : null;
      };
      const memberFields = [
        "name", "email", "cpf", "rg", "birth_date", "mother_name", "marital_status",
        "phone", "whatsapp", "caf_dap_number",
        "zip_code", "street", "number", "neighborhood", "city", "state", "address",
        "bank_name", "bank_code", "branch", "account_number", "account_type",
        "account_holder_name", "pix_key", "pix_key_type",
      ];
      const memberPatch: Record<string, unknown> = {};
      for (const f of memberFields) {
        if (body.member && body.member[f] !== undefined) memberPatch[f] = str(body.member[f], f === "address" ? 500 : 255);
      }
      if (memberPatch.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(memberPatch.email))) {
        return json({ error: "E-mail inválido" }, 400);
      }
      if (memberPatch.name !== undefined && !memberPatch.name) {
        return json({ error: "Nome é obrigatório" }, 400);
      }

      const spouseIn = body.spouse || null;
      const spousePatch = spouseIn
        ? {
            name: str(spouseIn.name), cpf: str(spouseIn.cpf), rg: str(spouseIn.rg),
            birth_date: str(spouseIn.birth_date), phone: str(spouseIn.phone),
            mother_name: str(spouseIn.mother_name),
          }
        : null;

      const dependentsIn = Array.isArray(body.dependents) ? body.dependents.slice(0, 30) : null;
      const dependents = dependentsIn
        ? dependentsIn
            .map((d: any) => ({
              name: str(d?.name), cpf: str(d?.cpf),
              birth_date: str(d?.birth_date), relationship: str(d?.relationship),
            }))
            .filter((d: any) => !!d.name)
        : null;

      const landIn = body.land || null;
      const landPatch = landIn
        ? {
            property_name: str(landIn.property_name),
            property_location: str(landIn.property_location, 500),
            property_registration_number: str(landIn.property_registration_number),
            possession_type: str(landIn.possession_type),
            total_area: num(landIn.total_area),
            productive_area: num(landIn.productive_area),
            cultivated_area: num(landIn.cultivated_area),
            area_unit: str(landIn.area_unit) || "ha",
          }
        : null;

      const payload = {
        member: memberPatch,
        ...(spousePatch ? { spouse: spousePatch } : {}),
        ...(dependents ? { dependents } : {}),
        ...(landPatch ? { land: landPatch } : {}),
      };

      await supabase.from("member_profile_updates")
        .delete().eq("member_id", session.memberId).eq("status", "pendente");

      const { data, error } = await supabase.from("member_profile_updates").insert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        payload,
        status: "pendente",
      }).select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ request: data });
    }

    if (path === "profile" && method === "DELETE") {
      await supabase.from("member_profile_updates")
        .delete().eq("member_id", session.memberId).eq("status", "pendente");
      return json({ ok: true });
    }

    // ------ DOCUMENTS: upload / delete ------
    if (path === "documents" && method === "POST") {
      const body = await req.json().catch(() => ({}));
      const documentType = String(body?.document_type || "").trim();
      const documentName = String(body?.document_name || "").trim().slice(0, 200);
      const fileBase64: string = String(body?.file_base64 || "");
      const fileName = String(body?.file_name || "arquivo").trim().slice(0, 120);
      if (!documentType) return json({ error: "Tipo de documento obrigatório" }, 400);
      const m = fileBase64.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
      if (!m) return json({ error: "Arquivo inválido" }, 400);
      const contentType = m[1];
      const allowed = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"];
      if (!allowed.includes(contentType)) return json({ error: "Formato não suportado (use PDF, JPG, PNG ou WEBP)" }, 400);
      const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      if (bin.byteLength > 10 * 1024 * 1024) return json({ error: "Arquivo maior que 10 MB" }, 400);
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `${session.memberId}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from("member-documents")
        .upload(filePath, bin, { contentType, upsert: false });
      if (upErr) return json({ error: upErr.message }, 400);
      const { data, error } = await supabase.from("member_documents").insert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        document_type: documentType,
        document_name: documentName || safeName,
        file_path: filePath,
        status: "pendente",
        uploaded_by_member: true,
      }).select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ document: data });
    }

    if (path === "documents" && method === "DELETE") {
      const id = url.searchParams.get("id");
      if (!id) return json({ error: "id obrigatório" }, 400);
      const { data: doc } = await supabase.from("member_documents")
        .select("id, member_id, file_path, status, uploaded_by_member")
        .eq("id", id).maybeSingle();
      if (!doc || doc.member_id !== session.memberId) return json({ error: "Não encontrado" }, 404);
      if (!doc.uploaded_by_member || doc.status !== "pendente") {
        return json({ error: "Somente documentos pendentes enviados por você podem ser excluídos" }, 400);
      }
      if (doc.file_path) await supabase.storage.from("member-documents").remove([doc.file_path]);
      await supabase.from("member_documents").delete().eq("id", id);
      return json({ ok: true });
    }

    // ------ ID CARD SETTINGS ------
    if (path === "id-card" && method === "GET") {
      const { data: settings } = await supabase
        .from("id_card_settings").select("*").eq("organization_id", session.organizationId).maybeSingle();
      const { data: member } = await supabase
        .from("members").select("id, name, cpf, photo_url, signature_url, whatsapp, registration_number, member_type, caf_dap_number, member_since")
        .eq("id", session.memberId).maybeSingle();
      const { data: org } = await supabase
        .from("organizations").select("name, logo_url").eq("id", session.organizationId).maybeSingle();
      return json({ settings, member, organization: org });
    }

    // ------ ID CARD: upload photo ------
    if (path === "id-card/photo" && method === "POST") {
      const body = await req.json().catch(() => ({}));
      const imageBase64: string | undefined = body?.imageBase64;
      if (!imageBase64) return json({ error: "imageBase64 obrigatório" }, 400);
      const m = imageBase64.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (!m) return json({ error: "Formato inválido" }, 400);
      const contentType = m[1];
      const ext = contentType.split("/")[1].replace("jpeg", "jpg");
      const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      if (bin.byteLength > 3 * 1024 * 1024) return json({ error: "Imagem maior que 3 MB" }, 400);
      const filePath = `${session.memberId}/photo-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("member-photos")
        .upload(filePath, bin, { contentType, upsert: true });
      if (upErr) return json({ error: upErr.message }, 400);
      const { data: pub } = supabase.storage.from("member-photos").getPublicUrl(filePath);
      const photoUrl = pub.publicUrl;
      const { error: updErr } = await supabase.from("members").update({ photo_url: photoUrl }).eq("id", session.memberId);
      if (updErr) return json({ error: updErr.message }, 400);
      return json({ photo_url: photoUrl });
    }

    // ------ ID CARD: upload signature ------
    if (path === "id-card/signature" && method === "POST") {
      const body = await req.json().catch(() => ({}));
      const imageBase64: string | undefined = body?.imageBase64;
      if (!imageBase64) return json({ error: "imageBase64 obrigatório" }, 400);
      const m = imageBase64.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (!m) return json({ error: "Formato inválido" }, 400);
      const contentType = m[1];
      const ext = contentType.split("/")[1].replace("jpeg", "jpg");
      const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      if (bin.byteLength > 2 * 1024 * 1024) return json({ error: "Imagem maior que 2 MB" }, 400);
      const filePath = `signatures/${session.memberId}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("member-photos")
        .upload(filePath, bin, { contentType, upsert: true });
      if (upErr) return json({ error: upErr.message }, 400);
      const { data: pub } = supabase.storage.from("member-photos").getPublicUrl(filePath);
      const sigUrl = pub.publicUrl;
      const { error: updErr } = await supabase.from("members").update({ signature_url: sigUrl }).eq("id", session.memberId);
      if (updErr) return json({ error: updErr.message }, 400);
      return json({ signature_url: sigUrl });
    }

    // ------ PRODUCTS LIST (for production form) ------
    if (path === "products" && method === "GET") {
      const { data } = await supabase
        .from("products").select("id, name, unit, category")
        .eq("organization_id", session.organizationId)
        .order("name");
      return json({ products: data || [] });
    }

    // ------ COMPRAS COLETIVAS (Purchase Campaigns) ------
    if (path === "campaigns" && method === "GET") {
      // List campaigns visible to the cooperado: open ones + ones the member has adhered to
      const { data: open } = await supabase
        .from("purchase_campaigns")
        .select("*")
        .eq("organization_id", session.organizationId)
        .in("status", ["aberta", "cotando", "encerrada", "fechada", "cancelada"])
        .order("ends_at", { ascending: true });

      const ids = (open || []).map((c: any) => c.id);
      let adhesionsByCampaign: Record<string, any> = {};
      let volumesByCampaign: Record<string, number> = {};

      if (ids.length) {
        const { data: myAdhesions } = await supabase
          .from("purchase_campaign_adhesions")
          .select("*")
          .in("campaign_id", ids)
          .eq("member_id", session.memberId);
        (myAdhesions || []).forEach((a: any) => { adhesionsByCampaign[a.campaign_id] = a; });

        const { data: allAdhesions } = await supabase
          .from("purchase_campaign_adhesions")
          .select("campaign_id, quantity")
          .in("campaign_id", ids);
        (allAdhesions || []).forEach((a: any) => {
          volumesByCampaign[a.campaign_id] = (volumesByCampaign[a.campaign_id] || 0) + Number(a.quantity || 0);
        });
      }

      // Fornecedor escolhido: só para quem participa da compra
      const winnerIds = (open || []).filter((c: any) => adhesionsByCampaign[c.id] && c.winning_quote_id).map((c: any) => c.winning_quote_id);
      const { data: winners } = winnerIds.length
        ? await supabase.from("purchase_campaign_quotes").select("id, supplier_name, delivery_days").in("id", winnerIds)
        : { data: [] };

      const enriched = (open || []).map(({ choice_reason: _r, created_by: _c, notified_at: _n, ...c }: any) => ({
        ...c,
        my_adhesion: adhesionsByCampaign[c.id] || null,
        total_volume: volumesByCampaign[c.id] || 0,
        supplier: (winners || []).find((w: any) => w.id === c.winning_quote_id) || null,
      }));
      return json({ campaigns: enriched });
    }

    if (path === "adhesion" && method === "POST") {
      const body = await req.json();
      const { campaign_id, quantity, notes } = body;
      if (!campaign_id || !quantity || Number(quantity) <= 0) {
        return json({ error: "Dados inválidos" }, 400);
      }

      // Confirm campaign belongs to the org and is open
      const { data: campaign } = await supabase
        .from("purchase_campaigns")
        .select("id, status, ends_at, organization_id")
        .eq("id", campaign_id)
        .maybeSingle();
      if (!campaign || campaign.organization_id !== session.organizationId) {
        return json({ error: "Campanha não encontrada" }, 404);
      }
      if (campaign.status !== "aberta") {
        return json({ error: "Campanha não está aceitando adesões" }, 400);
      }
      if (campaign.ends_at < hojeBrasilia()) {
        return json({ error: "O prazo para aderir terminou. Fale com a cooperativa." }, 400);
      }

      const { data, error } = await supabase
        .from("purchase_campaign_adhesions")
        .upsert({
          campaign_id,
          member_id: session.memberId,
          organization_id: session.organizationId,
          quantity: Number(quantity),
          notes: notes || null,
        }, { onConflict: "campaign_id,member_id" })
        .select()
        .single();
      if (error) return json({ error: error.message }, 400);
      return json({ adhesion: data });
    }

    if (path === "adhesion" && method === "DELETE") {
      const body = await req.json();
      const { campaign_id } = body;
      if (!campaign_id) return json({ error: "Dados inválidos" }, 400);

      const { data: campaign } = await supabase
        .from("purchase_campaigns")
        .select("status, ends_at, organization_id")
        .eq("id", campaign_id)
        .maybeSingle();
      if (!campaign || campaign.organization_id !== session.organizationId) {
        return json({ error: "Campanha não encontrada" }, 404);
      }
      if (campaign.status !== "aberta" || campaign.ends_at < hojeBrasilia()) {
        return json({ error: "Não é possível cancelar adesão após o encerramento" }, 400);
      }

      const { error } = await supabase
        .from("purchase_campaign_adhesions")
        .delete()
        .eq("campaign_id", campaign_id)
        .eq("member_id", session.memberId);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // ------ NOTIFICATIONS (in-app) ------
    if (path === "notifications" && method === "GET") {
      const { data } = await supabase
        .from("member_notifications")
        .select("id, title, body, type, link, data, read_at, created_at")
        .eq("member_id", session.memberId)
        .order("created_at", { ascending: false })
        .limit(50);
      return json({ notifications: data || [] });
    }
    if (path === "notifications/read" && method === "POST") {
      const body = await req.json().catch(() => ({}));
      const now = new Date().toISOString();
      if (body?.all) {
        await supabase.from("member_notifications").update({ read_at: now })
          .eq("member_id", session.memberId).is("read_at", null);
      } else if (body?.id) {
        await supabase.from("member_notifications").update({ read_at: now })
          .eq("member_id", session.memberId).eq("id", body.id);
      } else {
        return json({ error: "id ou all obrigatório" }, 400);
      }
      return json({ ok: true });
    }

    // ------ PUSH ------
    if (path === "push/vapid" && method === "GET") {
      return json({ vapid_public_key: Deno.env.get("VAPID_PUBLIC_KEY") || null });
    }
    if (path === "push/register" && method === "POST") {
      const body = await req.json();
      const sub = body?.subscription;
      if (!sub?.endpoint) return json({ error: "subscription inválida" }, 400);
      // Delete any existing token for this endpoint (across members) to avoid unique conflict
      await supabase.from("member_push_tokens").delete().eq("token", JSON.stringify(sub));
      const { error } = await supabase.from("member_push_tokens").insert({
        organization_id: session.organizationId,
        member_id: session.memberId,
        token: JSON.stringify(sub),
        user_agent: body?.user_agent || null,
        last_seen_at: new Date().toISOString(),
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    if (path === "push/unregister" && method === "POST") {
      const body = await req.json();
      const endpoint = body?.endpoint;
      if (!endpoint) return json({ error: "endpoint obrigatório" }, 400);
      // token stores full subscription JSON; match by substring on endpoint
      const { data: rows } = await supabase.from("member_push_tokens")
        .select("id, token").eq("member_id", session.memberId);
      const ids = (rows || []).filter((r: any) => {
        try { return JSON.parse(r.token).endpoint === endpoint; } catch { return false; }
      }).map((r: any) => r.id);
      if (ids.length) await supabase.from("member_push_tokens").delete().in("id", ids);
      return json({ ok: true });
    }

    // ------ COTA PARTE ------
    if (path === "quota" && method === "GET") {
      const { data: participation } = await supabase
        .from("cooperative_participation")
        .select("*")
        .eq("member_id", session.memberId)
        .eq("organization_id", session.organizationId)
        .maybeSingle();

      if (!participation) {
        return json({
          participation: null,
          payments: [],
          summary: { quota_value: 0, total_paid: 0, pending: 0, paid_count: 0, total_installments: 0 },
        });
      }

      const { data: payments } = await supabase
        .from("cooperative_quota_payments")
        .select("*")
        .eq("cooperative_participation_id", participation.id)
        .order("due_date").order("installment_number");

      const list = payments || [];
      // Conta também o que já foi descontado de parcelas ainda em aberto
      const total_paid = list.reduce((s: number, p: any) => s + Math.round(Number(p.status === "paid" ? p.amount : p.discounted_amount) * 100), 0) / 100;
      const paid_count = list.filter((p: any) => p.status === "paid").length;
      const quota_value = Number(participation.quota_value || 0);

      return json({
        participation,
        payments: list,
        summary: {
          quota_value,
          total_paid,
          pending: Math.max(0, quota_value - total_paid),
          paid_count,
          total_installments: participation.total_installments || list.length,
        },
      });
    }

    // ------ MEU FLUXO DE CAIXA ------
    if (path === "cashflow" && method === "GET") {
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      let q = supabase
        .from("member_cashflow_entries")
        .select("*")
        .eq("member_id", session.memberId)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (from) q = q.gte("entry_date", from);
      if (to) q = q.lte("entry_date", to);
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      const list = data || [];
      const inflow = list.filter((e: any) => e.kind === "inflow").reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const outflow = list.filter((e: any) => e.kind === "outflow").reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const { data: planRows } = await supabase
        .from("member_production_plan")
        .select("product_type")
        .eq("member_id", session.memberId);
      const products = Array.from(
        new Set((planRows || []).map((r: any) => String(r.product_type || "").trim()).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b, "pt-BR"));
      return json({ entries: list, products, summary: { inflow, outflow, balance: inflow - outflow } });
    }
    if (path === "cashflow" && method === "POST") {
      const body = await req.json();
      const kind = body.kind === "outflow" ? "outflow" : body.kind === "inflow" ? "inflow" : null;
      const amount = Number(body.amount);
      if (!kind || !body.entry_date || !isFinite(amount) || amount <= 0) {
        return json({ error: "Campos obrigatórios inválidos" }, 400);
      }
      const { data, error } = await supabase
        .from("member_cashflow_entries")
        .insert({
          member_id: session.memberId,
          organization_id: session.organizationId,
          kind,
          amount,
          entry_date: body.entry_date,
          category: body.category || null,
          description: body.description || null,
          product_type: body.product_type ? String(body.product_type).trim() : null,
        })
        .select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ entry: data });
    }
    if (path === "cashflow" && method === "PATCH") {
      const body = await req.json();
      if (!body.id) return json({ error: "id obrigatório" }, 400);
      const patch: Record<string, unknown> = {};
      if (body.amount !== undefined) {
        const amount = Number(body.amount);
        if (!isFinite(amount) || amount <= 0) return json({ error: "Valor inválido" }, 400);
        patch.amount = amount;
      }
      if (body.kind === "inflow" || body.kind === "outflow") patch.kind = body.kind;
      if (body.entry_date) patch.entry_date = body.entry_date;
      if (body.category !== undefined) patch.category = body.category || null;
      if (body.description !== undefined) patch.description = body.description || null;
      if (body.product_type !== undefined) patch.product_type = body.product_type ? String(body.product_type).trim() : null;
      const { data, error } = await supabase
        .from("member_cashflow_entries")
        .update(patch)
        .eq("id", body.id)
        .eq("member_id", session.memberId)
        .select().single();
      if (error) return json({ error: error.message }, 400);
      return json({ entry: data });
    }
    if (path === "cashflow" && method === "DELETE") {
      const id = url.searchParams.get("id");
      if (!id) return json({ error: "id obrigatório" }, 400);
      const { error } = await supabase
        .from("member_cashflow_entries")
        .delete().eq("id", id).eq("member_id", session.memberId);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: "Endpoint não encontrado" }, 404);
  } catch (e) {
    return json({ error: "Erro interno", detail: String(e) }, 500);
  }
});
