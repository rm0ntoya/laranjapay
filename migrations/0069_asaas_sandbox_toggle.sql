ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS asaas_sandbox_enabled boolean NOT NULL DEFAULT false;
