
-- Create storage bucket for contract files
INSERT INTO storage.buckets (id, name, public) VALUES ('contracts', 'contracts', true);

-- Create policy to allow all operations on contract files
CREATE POLICY "Anyone can upload contract files" ON storage.objects
FOR INSERT WITH CHECK (bucket_id = 'contracts');

CREATE POLICY "Anyone can view contract files" ON storage.objects
FOR SELECT USING (bucket_id = 'contracts');

CREATE POLICY "Anyone can update contract files" ON storage.objects
FOR UPDATE USING (bucket_id = 'contracts');

CREATE POLICY "Anyone can delete contract files" ON storage.objects
FOR DELETE USING (bucket_id = 'contracts');
