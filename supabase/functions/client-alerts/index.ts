import {createClient} from 'npm:@supabase/supabase-js@2';
import {corsHeaders} from 'npm:@supabase/supabase-js@2/cors';
import {z} from 'npm:zod@3';
import {sendOne} from '../_shared/webpush.ts';
const json=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const allowedEndpoint=(s:string)=>{try{const u=new URL(s);return u.protocol==='https:'&& /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(u.hostname);}catch{return false;}};
const schema=z.object({action:z.enum(['scan','register','unregister','key','daily','dispatch']).default('scan'),contract_id:z.string().uuid().optional(),subscription:z.object({endpoint:z.string().url().max(2000),keys:z.object({p256dh:z.string().max(200),auth:z.string().max(200)})}).optional()});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 const sb=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'');
 try{
 const parsed=schema.safeParse(await req.json());if(!parsed.success)return json({error:'Dados inválidos.'},400);
 const body=parsed.data;
 const cronHeader=req.headers.get('x-cron-token');
 const cronToken=cronHeader?(await sb.from('radar_cron_token').select('token').eq('id',1).maybeSingle()).data?.token:null;
 const internal=!!cronHeader&&!!cronToken&&cronHeader===cronToken;
 let c:string|null=null;let uid:string|null=null;
 if(!internal){
 const auth=req.headers.get('Authorization')||'';
 const user=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_ANON_KEY')||'',{global:{headers:{Authorization:auth}}});
 const {data:{user:u}}=await user.auth.getUser();if(!u)return json({error:'Entre novamente.'},401);uid=u.id;
 const {data:cid}=await user.rpc('get_user_contract',{_user_id:u.id});if(!cid)return json({error:'Contrato fora de vigência.'},403);c=cid;
 if(body.action==='daily'||body.action==='dispatch')return json({error:'Sem permissão.'},403);
 }
 if(body.action==='key')return json({key:Deno.env.get('VAPID_PUBLIC_KEY')});
 if(body.action==='register'){
 if(!uid||!c||!body.subscription||!allowedEndpoint(body.subscription.endpoint))return json({error:'Assinatura inválida.'},400);
 const {error}=await sb.from('client_push_tokens').upsert({user_id:uid,contract_id:c,token:JSON.stringify(body.subscription),user_agent:req.headers.get('User-Agent')},{onConflict:'user_id,token'});if(error)throw error;return json({ok:true});}
 if(body.action==='unregister'){
 if(uid){const {error}=await sb.from('client_push_tokens').delete().eq('user_id',uid);if(error)throw error;}return json({ok:true});}
 let contracts:string[]=[];
 if(internal&&body.contract_id)contracts=[body.contract_id];else if(c)contracts=[c];else{
 const {data}=await sb.from('external_users').select('contract_id').eq('is_active',true);contracts=[...new Set((data||[]).map(x=>x.contract_id))];}
 let sent=0;
 for(const id of contracts){
 const {error}=await sb.rpc('generate_client_alerts',{_contract:id});if(error)continue;
 const {data:alerts}=await sb.from('client_notifications').select('*').eq('contract_id',id).is('push_sent_at',null).limit(100);
 const {data:links}=await sb.from('external_users').select('user_id').eq('contract_id',id).eq('is_active',true);
 const ids=(links||[]).map(x=>x.user_id);if(!ids.length)continue;
 const {data:tokens}=await sb.from('client_push_tokens').select('id,token').eq('contract_id',id).in('user_id',ids);
 const {data:contract}=await sb.from('contracts').select('organization_id,is_active,start_date,end_date,delivered_at').eq('id',id).single();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date());
 if(!contract||!contract.is_active||contract.delivered_at||(contract.start_date&&contract.start_date>today)||(contract.end_date&&contract.end_date<today))continue;
 const {data:org}=await sb.from('organizations').select('slug').eq('id',contract.organization_id).single();
 for(const a of alerts||[]){
 const {data:claimed}=await sb.from('client_notifications').update({push_sent_at:new Date().toISOString()}).eq('id',a.id).is('push_sent_at',null).select('id');if(!claimed?.length)continue;
 for(const t of tokens||[]){try{const sub=JSON.parse(t.token);if(!allowedEndpoint(sub.endpoint))continue;
 const r=await sendOne(sub,JSON.stringify({title:a.title,body:a.body,tag:a.id,link:`https://agronexo.institutomeio.app.br/${org?.slug}/cliente/avisos`}));
 if(r.ok)sent++;else if(r.status===404||r.status===410)await sb.from('client_push_tokens').delete().eq('id',t.id);
 }catch{ /* failed subscription, don't disclose endpoints */ }}
 }
 }
 return json({ok:true,sent});
 }catch{return json({error:'Não foi possível atualizar os avisos.'},500);}
});
