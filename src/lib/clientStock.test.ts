import {describe,it,expect} from 'vitest';
import {menuNeeds,stockMetrics,stockAlerts,validatePlans,validateOrder,type StockSnapshot} from './clientStock';
const s:StockSnapshot={products:[{id:'a',product_type:'Melancia',unit:'kg',quantity:100,used_quantity:20,balance:10}],movements:[],settings:[],menus:[]};
describe('estoque do cliente',()=>{
 it('consumo é quantidade por pessoa vezes pessoas',()=>expect(menuNeeds([{contract_product_id:'a',qty_per_person:.15}],120)).toEqual({a:18}));
 it('cobertura menor que 3 dias dispara aviso',()=>{const t={...s,menus:[{id:'m',menu_date:'2026-12-03',meal:'Almoço',people:70,status:'planejado',notes:null,items:[{contract_product_id:'a',qty_per_person:1}]}]};expect(stockMetrics(t,s.products[0],'2026-12-02').coverage).toBe(1);expect(stockAlerts(t,'2026-12-02').some(x=>x.key==='coverage:a')).toBe(true);});
 it('3 dias não dispara alerta de cobertura',()=>{const t={...s,products:[{...s.products[0],balance:30}],menus:[{id:'m',menu_date:'2026-12-03',meal:'Almoço',people:70,status:'planejado',notes:null,items:[{contract_product_id:'a',qty_per_person:1}]}]};expect(stockAlerts(t,'2026-12-02').some(x=>x.key==='coverage:a')).toBe(false);});
 it('LLM não adiciona produto fora do contrato',()=>expect(validatePlans([{date:'2026-12-03',people:1,items:[{product_id:'b',qty_per_person:1}]}],s)).toEqual([]));
 it('LLM não excede saldo ao somar dias',()=>expect(validatePlans([1,2].map(()=>({date:'2026-12-03',people:1,items:[{product_id:'a',qty_per_person:6}]})),s)).toHaveLength(1));
 it('pedido sugerido respeita saldo do contrato',()=>expect(validateOrder([{product_id:'a',quantity:99},{product_id:'b',quantity:5}],[{id:'a',pending:20}])).toEqual([{product_id:'a',quantity:20}]));
 it('lote inteiramente consumido não gera alerta de validade',()=>{const t={...s,movements:[{id:'1',contract_product_id:'a',kind:'entrada',origin:'entrega',quantity:5,movement_date:'2026-12-01',expires_on:'2026-12-02',created_at:'',notes:null,confirmed_received:true},{id:'2',contract_product_id:'a',kind:'saida',origin:'manual',quantity:5,movement_date:'2026-12-02',expires_on:null,created_at:'',notes:null,confirmed_received:true}]};expect(stockMetrics(t,s.products[0],'2026-12-02').expiry).toBeNull();});
});
