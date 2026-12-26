-- Create app_role enum for user roles
CREATE TYPE public.app_role AS ENUM ('admin', 'user', 'external');

-- Create user_roles table to store user roles separately (security best practice)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE (user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create external_users table to link users to contracts
CREATE TABLE public.external_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE CASCADE NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE (user_id, contract_id)
);

-- Enable RLS on external_users
ALTER TABLE public.external_users ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check user roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Create function to get user's contract (for external users)
CREATE OR REPLACE FUNCTION public.get_user_contract(_user_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT contract_id
  FROM public.external_users
  WHERE user_id = _user_id
    AND is_active = true
  LIMIT 1
$$;

-- Create function to get contract producers
CREATE OR REPLACE FUNCTION public.get_user_contract_producers(_user_id UUID)
RETURNS TABLE (member_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT cpm.member_id
  FROM public.external_users eu
  JOIN public.contract_products cp ON cp.contract_id = eu.contract_id
  JOIN public.contract_product_members cpm ON cpm.contract_product_id = cp.id
  WHERE eu.user_id = _user_id
    AND eu.is_active = true
$$;

-- RLS Policies for user_roles
CREATE POLICY "Admins can view all user roles"
  ON public.user_roles FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert user roles"
  ON public.user_roles FOR INSERT
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update user roles"
  ON public.user_roles FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete user roles"
  ON public.user_roles FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT
  USING (user_id = auth.uid());

-- RLS Policies for external_users
CREATE POLICY "Admins can view all external users"
  ON public.external_users FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can create external users"
  ON public.external_users FOR INSERT
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update external users"
  ON public.external_users FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete external users"
  ON public.external_users FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "External users can view their own record"
  ON public.external_users FOR SELECT
  USING (user_id = auth.uid());

-- Update member_production RLS to filter by contract for external users
DROP POLICY IF EXISTS "Allow all operations on member_production" ON public.member_production;

CREATE POLICY "Admins can manage all production"
  ON public.member_production FOR ALL
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Regular users can manage all production"
  ON public.member_production FOR ALL
  USING (public.has_role(auth.uid(), 'user'));

CREATE POLICY "External users can view contract productions"
  ON public.member_production FOR SELECT
  USING (
    public.has_role(auth.uid(), 'external') AND
    member_id IN (SELECT member_id FROM public.get_user_contract_producers(auth.uid())) AND
    status = 'pending' AND
    (acceptance_deadline IS NULL OR acceptance_deadline >= CURRENT_DATE)
  );

-- Trigger to update updated_at
CREATE TRIGGER update_user_roles_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_external_users_updated_at
  BEFORE UPDATE ON public.external_users
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Migrate existing profiles roles to user_roles table
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, role::public.app_role
FROM public.profiles
WHERE role IN ('admin', 'user')
ON CONFLICT (user_id, role) DO NOTHING;