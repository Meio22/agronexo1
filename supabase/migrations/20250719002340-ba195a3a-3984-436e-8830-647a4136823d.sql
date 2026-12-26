
-- Create the contracts storage bucket
INSERT INTO storage.buckets (id, name, public) 
VALUES ('contracts', 'contracts', true);

-- Create RLS policies for the contracts bucket
CREATE POLICY "Allow public access to contracts bucket" ON storage.objects
FOR ALL USING (bucket_id = 'contracts');
