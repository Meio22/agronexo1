export interface StockProduct { id: string; product_type: string; unit: string; quantity: number; used_quantity: number; balance: number; }
export interface StockMovement { id: string; contract_product_id: string; kind: string; origin: string; quantity: number; movement_date: string; expires_on: string | null; created_at: string; notes: string | null; confirmed_received: boolean; }
export interface StockSetting { contract_product_id: string; min_quantity: number; shelf_life_days: number | null; }
export interface MenuItem { contract_product_id: string; qty_per_person: number; }
export interface ClientMenu { id: string; menu_date: string; meal: string; people: number; status: string; notes: string | null; items: MenuItem[]; }
export interface StockSnapshot { products: StockProduct[]; movements: StockMovement[]; settings: StockSetting[]; menus: ClientMenu[]; }
export const round = (n: number) => Math.round(n * 1000) / 1000;
export function menuNeeds(items: MenuItem[], people: number) {
 const totals: Record<string, number> = {};
 for (const i of items) totals[i.contract_product_id] = round((totals[i.contract_product_id] || 0) + i.qty_per_person * people);
 return totals;
}
export function daysBetween(a: string, b: string) { return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000); }
export function stockMetrics(s: StockSnapshot, p: StockProduct, today: string) {
 const consumed = s.movements.filter(m=>m.contract_product_id===p.id && m.kind==='saida' && m.origin!=='perda' && daysBetween(m.movement_date,today)>=0 && daysBetween(m.movement_date,today)<14).reduce((n,m)=>n+Number(m.quantity),0);
 const planned = s.menus.filter(m=>m.status==='planejado' && daysBetween(today,m.menu_date)>=0 && daysBetween(today,m.menu_date)<7).reduce((n,m)=>n+(menuNeeds(m.items,m.people)[p.id]||0),0);
 const average = round(consumed/14);
 const daily = planned>0 ? planned/7 : average;
 const coverage = daily>0 ? Math.floor(Number(p.balance)/daily) : null;
 // Conservative FIFO estimate: consumed stock is deducted from oldest received batches.
 const movements = s.movements.filter(m=>m.contract_product_id===p.id);
 let debit = movements.reduce((n,m)=>n+(m.kind==='saida' ? Number(m.quantity) : m.kind==='ajuste' && m.quantity<0 ? -Number(m.quantity) : 0),0);
 const lots = movements.filter(m=>m.kind==='entrada').sort((a,b)=>a.movement_date.localeCompare(b.movement_date)).map(m=>{
  const taken=Math.min(debit,Number(m.quantity)); debit-=taken; return {date:m.expires_on,remaining:Number(m.quantity)-taken};
 });
 const expiry=lots.filter(l=>l.remaining>0 && l.date).map(l=>l.date as string).sort()[0]||null;
 const minimum=Number(s.settings.find(x=>x.contract_product_id===p.id)?.min_quantity||0);
 return {average,planned:round(planned),coverage,expiry,minimum,shortage:round(Math.max(0,planned-p.balance))};
}
export function stockAlerts(s: StockSnapshot,today:string) {
 return s.products.flatMap(p=>{
  const m=stockMetrics(s,p,today); const alerts: {key:string;title:string;body:string;kind:string}[]=[];
  if(m.minimum>0 && p.balance<m.minimum) alerts.push({key:`min:${p.id}`,kind:'estoque',title:`Estoque baixo: ${p.product_type}`,body:`Saldo ${p.balance} ${p.unit}; mínimo ${m.minimum} ${p.unit}.`});
  if(m.coverage!==null && m.coverage<3) alerts.push({key:`coverage:${p.id}`,kind:'estoque',title:`Cobertura curta: ${p.product_type}`,body:`Estoque para ${m.coverage} dias. Consumo previsto da semana: ${m.planned} ${p.unit}.`});
  if(m.expiry && daysBetween(today,m.expiry)<=2) alerts.push({key:`expiry:${p.id}:${m.expiry}`,kind:'validade',title:`Validade: ${p.product_type}`,body:`Lote com saldo estimado vence em ${m.expiry.split('-').reverse().join('/')}. Confira a validade real.`});
  return alerts;
 });
}
export interface AssistantPlan { date: string; meal: string; people: number; items: {product_id:string;qty_per_person:number}[]; }
/** Treat all LLM output as untrusted. Reject any plan which exceeds current stock. */
export function validatePlans(raw: unknown,s:StockSnapshot):AssistantPlan[] {
 if(!Array.isArray(raw)) return [];
 const remaining=new Map(s.products.map(p=>[p.id,Number(p.balance)])); const plans:AssistantPlan[]=[];
 for(const x of raw.slice(0,14)) {
  if(!x || typeof x!=='object') continue;
  const r=x as AssistantPlan;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)|| !Number.isInteger(r.people)||r.people<1||r.people>100000||!Array.isArray(r.items)||!r.items.length) continue;
  const totals:Record<string,number>={}; let valid=true;
  for(const i of r.items) { if(!remaining.has(i.product_id)||!Number.isFinite(i.qty_per_person)||i.qty_per_person<=0){valid=false;break;} totals[i.product_id]=round((totals[i.product_id]||0)+i.qty_per_person*r.people); }
  if(!valid||Object.entries(totals).some(([id,n])=>n>(remaining.get(id)||0))) continue;
  for(const [id,n] of Object.entries(totals)) remaining.set(id,round((remaining.get(id)||0)-n));
  plans.push({date:r.date,meal:String(r.meal||'Almoço').slice(0,100),people:r.people,items:r.items.map(i=>({product_id:i.product_id,qty_per_person:i.qty_per_person}))});
 }
 return plans;
}
export function validateOrder(raw:unknown, available: {id:string;pending:number}[]) {
 if(!Array.isArray(raw)) return [];
 const out=new Map<string,number>();
 for(const r of raw) {if(!r || !Number.isFinite(r.quantity)||r.quantity<=0) continue; const p=available.find(p=>p.id===r.product_id); if(!p)continue; out.set(p.id,Math.min(p.pending,round((out.get(p.id)||0)+r.quantity)));}
 return [...out].filter(([,q])=>q>0).map(([product_id,quantity])=>({product_id,quantity}));
}
