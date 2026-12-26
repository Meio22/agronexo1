-- Habilitar RLS nas tabelas de cash flow se ainda não estiver habilitado
ALTER TABLE IF EXISTS public.cash_inflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.cash_outflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.recurring_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.bank_reconciliation ENABLE ROW LEVEL SECURITY;

-- Criar políticas permissivas para cash_inflows
DROP POLICY IF EXISTS "Users can view cash inflows" ON public.cash_inflows;
CREATE POLICY "Users can view cash inflows" 
ON public.cash_inflows 
FOR SELECT 
USING (true);

DROP POLICY IF EXISTS "Users can create cash inflows" ON public.cash_inflows;
CREATE POLICY "Users can create cash inflows" 
ON public.cash_inflows 
FOR INSERT 
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update cash inflows" ON public.cash_inflows;
CREATE POLICY "Users can update cash inflows" 
ON public.cash_inflows 
FOR UPDATE 
USING (true);

DROP POLICY IF EXISTS "Users can delete cash inflows" ON public.cash_inflows;
CREATE POLICY "Users can delete cash inflows" 
ON public.cash_inflows 
FOR DELETE 
USING (true);

-- Criar políticas permissivas para cash_outflows
DROP POLICY IF EXISTS "Users can view cash outflows" ON public.cash_outflows;
CREATE POLICY "Users can view cash outflows" 
ON public.cash_outflows 
FOR SELECT 
USING (true);

DROP POLICY IF EXISTS "Users can create cash outflows" ON public.cash_outflows;
CREATE POLICY "Users can create cash outflows" 
ON public.cash_outflows 
FOR INSERT 
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update cash outflows" ON public.cash_outflows;
CREATE POLICY "Users can update cash outflows" 
ON public.cash_outflows 
FOR UPDATE 
USING (true);

DROP POLICY IF EXISTS "Users can delete cash outflows" ON public.cash_outflows;
CREATE POLICY "Users can delete cash outflows" 
ON public.cash_outflows 
FOR DELETE 
USING (true);

-- Criar políticas permissivas para bank_accounts
DROP POLICY IF EXISTS "Users can view bank accounts" ON public.bank_accounts;
CREATE POLICY "Users can view bank accounts" 
ON public.bank_accounts 
FOR SELECT 
USING (true);

DROP POLICY IF EXISTS "Users can create bank accounts" ON public.bank_accounts;
CREATE POLICY "Users can create bank accounts" 
ON public.bank_accounts 
FOR INSERT 
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update bank accounts" ON public.bank_accounts;
CREATE POLICY "Users can update bank accounts" 
ON public.bank_accounts 
FOR UPDATE 
USING (true);

DROP POLICY IF EXISTS "Users can delete bank accounts" ON public.bank_accounts;
CREATE POLICY "Users can delete bank accounts" 
ON public.bank_accounts 
FOR DELETE 
USING (true);

-- Criar políticas permissivas para recurring_transactions
DROP POLICY IF EXISTS "Users can view recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can view recurring transactions" 
ON public.recurring_transactions 
FOR SELECT 
USING (true);

DROP POLICY IF EXISTS "Users can create recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can create recurring transactions" 
ON public.recurring_transactions 
FOR INSERT 
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can update recurring transactions" 
ON public.recurring_transactions 
FOR UPDATE 
USING (true);

DROP POLICY IF EXISTS "Users can delete recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can delete recurring transactions" 
ON public.recurring_transactions 
FOR DELETE 
USING (true);

-- Criar políticas permissivas para bank_reconciliation
DROP POLICY IF EXISTS "Users can view bank reconciliation" ON public.bank_reconciliation;
CREATE POLICY "Users can view bank reconciliation" 
ON public.bank_reconciliation 
FOR SELECT 
USING (true);

DROP POLICY IF EXISTS "Users can create bank reconciliation" ON public.bank_reconciliation;
CREATE POLICY "Users can create bank reconciliation" 
ON public.bank_reconciliation 
FOR INSERT 
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update bank reconciliation" ON public.bank_reconciliation;
CREATE POLICY "Users can update bank reconciliation" 
ON public.bank_reconciliation 
FOR UPDATE 
USING (true);

DROP POLICY IF EXISTS "Users can delete bank reconciliation" ON public.bank_reconciliation;
CREATE POLICY "Users can delete bank reconciliation" 
ON public.bank_reconciliation 
FOR DELETE 
USING (true);