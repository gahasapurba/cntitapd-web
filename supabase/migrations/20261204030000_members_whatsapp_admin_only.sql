-- Nomor WhatsApp pengurus hanya untuk admin.
-- Policy "Public read members" (USING true) membuka semua kolom ke pengunjung anonim, termasuk `whatsapp`,
-- padahal formulir admin menyebutnya "hanya terlihat oleh admin". Policy baris tetap; hak baca anon
-- dipersempit per kolom. Admin (authenticated) tetap membaca semua kolom. Tidak ada data yang diubah.
REVOKE SELECT ON public.members FROM anon;
GRANT SELECT (id, tenure_id, division_id, role_id, name, image, motto, responsibilities, sort_order, created_at, updated_at)
  ON public.members TO anon;

NOTIFY pgrst, 'reload schema';
