import {useQuery,useQueryClient,useMutation} from '@tanstack/react-query';
import {supabase} from '@/integrations/supabase/client';
import {useClientPortal} from '@/contexts/ClientPortalContext';
import type {StockSnapshot} from '@/lib/clientStock';
import type {Json} from '@/integrations/supabase/types';
export function useClientStock() {
 const {contract}=useClientPortal();
 return useStockSnapshot(contract?.id);
}
export function useStockSnapshot(contractId?:string) {
 return useQuery({queryKey:['client-stock',contractId],enabled:!!contractId,queryFn:async()=>{
 const {data,error}=await supabase.rpc('get_my_client_stock',{_contract_id:contractId}); if(error)throw error; return data as unknown as StockSnapshot;
 }});
}
export function useInventoryAction() {
 const qc=useQueryClient();
 return useMutation({mutationFn:async({action,payload}:{action:string;payload:Json})=>{
 const {data,error}=await supabase.rpc('manage_client_inventory',{_action:action,_payload:payload}); if(error)throw error;
 await supabase.functions.invoke('client-alerts',{body:{action:'scan'}}); return data;
 },onSuccess:()=>{qc.invalidateQueries({queryKey:['client-stock']});qc.invalidateQueries({queryKey:['client-notifications']});}});
}
