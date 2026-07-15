CREATE TABLE IF NOT EXISTS withdrawal_pix_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  label text,
  pix_key text NOT NULL,
  pix_key_type text NOT NULL,
  recipient_name text NOT NULL,
  recipient_document text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS withdrawal_pix_keys_user_key_uq
  ON withdrawal_pix_keys (user_id, pix_key);
