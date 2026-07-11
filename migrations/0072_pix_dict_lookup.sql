CREATE TABLE IF NOT EXISTS pix_dict_lookups (
  lookup_key text PRIMARY KEY,
  found boolean NOT NULL,
  owner_name text,
  owner_document text,
  bank_name text,
  ispb text,
  key_type text,
  looked_up_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS dict_window_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS dict_window_count integer NOT NULL DEFAULT 0;
