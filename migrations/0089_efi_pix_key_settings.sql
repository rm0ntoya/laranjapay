ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS efi_pix_key_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS efi_pix_key_last_create_attempt_at timestamptz;
