-- Add acceptance_deadline column to member_production table
ALTER TABLE public.member_production 
ADD COLUMN acceptance_deadline DATE;