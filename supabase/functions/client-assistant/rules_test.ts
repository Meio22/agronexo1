import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { validatePlans, validateOrder, type StockSnapshot } from '../_shared/clientStock.ts';
const s: StockSnapshot = {products:[{id:'registered',product_type:'Melancia',unit:'kg',quantity:100,used_quantity:90,balance:10}],movements:[],menus:[],settings:[]};
Deno.test('assistant rejects unregistered contract products',()=>{
 assertEquals(validatePlans([{date:'2026-12-03',people:120,items:[{product_id:'unknown',qty_per_person:.01}]}],s),[]);
});
Deno.test('assistant sums proposed meals before checking stock',()=>{
 const meals=[1,2].map(()=>({date:'2026-12-03',people:120,items:[{product_id:'registered',qty_per_person:.05}]}));
 assertEquals(validatePlans(meals,s).length,1);
});
Deno.test('delivery suggestion never exceeds remaining contract quantity',()=>{
 assertEquals(validateOrder([{product_id:'registered',quantity:50}],[{id:'registered',pending:10}]),[{product_id:'registered',quantity:10}]);
});