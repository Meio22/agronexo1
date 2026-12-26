
-- Create the cooperative-participation storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('cooperative-participation', 'cooperative-participation', true);

-- Create storage policies for the cooperative-participation bucket
CREATE POLICY "Allow public uploads to cooperative-participation bucket"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'cooperative-participation');

CREATE POLICY "Allow public access to cooperative-participation bucket"
ON storage.objects FOR SELECT
USING (bucket_id = 'cooperative-participation');

CREATE POLICY "Allow public updates to cooperative-participation bucket"
ON storage.objects FOR UPDATE
USING (bucket_id = 'cooperative-participation');

CREATE POLICY "Allow public deletes from cooperative-participation bucket"
ON storage.objects FOR DELETE
USING (bucket_id = 'cooperative-participation');

-- Add payment_proof_file_path column to cooperative_participation table if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'cooperative_participation' 
                   AND column_name = 'payment_proof_file_path') THEN
        ALTER TABLE public.cooperative_participation 
        ADD COLUMN payment_proof_file_path TEXT;
    END IF;
END $$;
