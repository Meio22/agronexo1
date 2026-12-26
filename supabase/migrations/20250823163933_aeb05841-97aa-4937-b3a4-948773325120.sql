-- Create enum for program types
CREATE TYPE public.government_program_type AS ENUM ('PAA', 'PNAE', 'BOTH');

-- Create enum for PAA modalities
CREATE TYPE public.paa_modality AS ENUM ('institucional', 'estoque', 'doacao');

-- Create enum for PNAE priority types
CREATE TYPE public.pnae_priority AS ENUM ('local', 'assentado', 'quilombola', 'indigena', 'organico');

-- Add program-specific columns to member_production table
ALTER TABLE public.member_production 
ADD COLUMN government_program public.government_program_type DEFAULT 'PAA',
ADD COLUMN paa_modality public.paa_modality DEFAULT 'institucional',
ADD COLUMN pnae_priorities public.pnae_priority[] DEFAULT '{}',
ADD COLUMN is_organic boolean DEFAULT false,
ADD COLUMN dap_number character varying,
ADD COLUMN organic_certification character varying;

-- Create producer limits tracking table
CREATE TABLE public.producer_program_limits (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id uuid NOT NULL,
  program_type public.government_program_type NOT NULL,
  year integer NOT NULL DEFAULT EXTRACT(year FROM now()),
  annual_limit numeric NOT NULL DEFAULT 20000,
  used_amount numeric NOT NULL DEFAULT 0,
  remaining_amount numeric GENERATED ALWAYS AS (annual_limit - used_amount) STORED,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(member_id, program_type, year)
);

-- Enable RLS on new table
ALTER TABLE public.producer_program_limits ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for producer_program_limits
CREATE POLICY "Users can view producer program limits" 
ON public.producer_program_limits 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create producer program limits" 
ON public.producer_program_limits 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update producer program limits" 
ON public.producer_program_limits 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete producer program limits" 
ON public.producer_program_limits 
FOR DELETE 
USING (true);

-- Create trigger for updating timestamps
CREATE TRIGGER update_producer_program_limits_updated_at
BEFORE UPDATE ON public.producer_program_limits
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();