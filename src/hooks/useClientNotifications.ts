import {useEffect} from 'react';import {useQuery,useQueryClient} from '@tanstack/react-query';import {supabase} from '@/integrations/supabase/client';import {useClientPortal} from '@/contexts/ClientPortalContext';
let audio:AudioContext|undefined;
let lastBeep = 0;
export async function enableAlertSound(){audio=audio||new AudioContext();await audio.resume();}
function beep(){if(Date.now()-lastBeep<500)return;lastBeep=Date.now();if(!audio||audio.state!=='running')return;const osc=audio.createOscillator(),gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);osc.frequency.value=740;gain.gain.setValueAtTime(.15,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.35);osc.start();osc.stop(audio.currentTime+.35);}
export function useClientNotifications(){
 const {contract,userId}=useClientPortal();const qc=useQueryClient();
 const q=useQuery({queryKey:['client-notifications',contract?.id,userId],enabled:!!contract?.id,queryFn:async()=>{const {data,error}=await supabase.from('client_notifications').select('*').eq('contract_id',contract?.id||'').order('created_at',{ascending:false}).limit(100);if(error)throw error;return data;}});
 useEffect(()=>{if(!contract?.id)return;
 const channel=supabase.channel(`client-alerts-${contract.id}-${Math.random()}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'client_notifications',filter:`contract_id=eq.${contract.id}`},()=>{qc.invalidateQueries({queryKey:['client-notifications']});qc.invalidateQueries({queryKey:['client-stock']});if(localStorage.getItem(`client-sound-${userId}`)==='yes')beep();}).subscribe();
 return ()=>{supabase.removeChannel(channel);};
 },[contract?.id,userId,qc]);
 return q;
}
