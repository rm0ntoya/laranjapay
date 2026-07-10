CREATE TYPE temporary_pix_key_status AS ENUM (
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING',
  'DELETION_REQUESTED', 'DELETED', 'RETIRED', 'ERROR'
);

CREATE TABLE temporary_pix_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key_id text UNIQUE,
  pix_key text UNIQUE,
  status temporary_pix_key_status NOT NULL DEFAULT 'CREATING',

  assigned_user_id uuid REFERENCES users(id),
  assigned_session_id uuid,

  provider_status text,
  can_be_deleted boolean,
  cannot_be_deleted_reason text,

  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  assigned_at timestamptz,
  expires_at timestamptz,
  deletion_requested_at timestamptz,
  deleted_at timestamptz,
  retired_at timestamptz,

  create_attempts integer NOT NULL DEFAULT 0,
  delete_attempts integer NOT NULL DEFAULT 0,
  last_error_code text,
  last_error_message text,

  CONSTRAINT temp_keys_assigned_fields_consistent CHECK (
    (status IN ('ASSIGNED','EXPIRING','DELETION_REQUESTED','DELETED','RETIRED'))
    OR (assigned_user_id IS NULL AND assigned_session_id IS NULL)
  )
);

CREATE INDEX temp_keys_available_idx ON temporary_pix_keys (status, activated_at);
CREATE INDEX temp_keys_expiry_idx ON temporary_pix_keys (expires_at);
CREATE INDEX temp_keys_user_idx ON temporary_pix_keys (assigned_user_id, status);

CREATE TYPE temporary_pix_session_status AS ENUM ('ACTIVE', 'CLOSING', 'CLOSED', 'FAILED');

CREATE TABLE temporary_pix_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  temporary_pix_key_id uuid NOT NULL UNIQUE REFERENCES temporary_pix_keys(id),
  status temporary_pix_session_status NOT NULL DEFAULT 'ACTIVE',
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  closed_at timestamptz,
  close_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uniq_active_temp_pix_session_per_user
  ON temporary_pix_sessions (user_id)
  WHERE status IN ('ACTIVE', 'CLOSING');

CREATE TYPE temporary_pix_receipt_classification AS ENUM (
  'VALID_IN_WINDOW', 'VALID_DURING_DELETION_GRACE', 'LATE_AFTER_EXPIRATION', 'ORPHAN_KEY'
);

CREATE TABLE temporary_pix_key_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_transaction_id text NOT NULL UNIQUE,
  end_to_end_id text NOT NULL UNIQUE,

  temporary_pix_key_id uuid REFERENCES temporary_pix_keys(id),
  temporary_pix_session_id uuid REFERENCES temporary_pix_sessions(id),
  user_id uuid REFERENCES users(id),
  transacao_id uuid REFERENCES transacoes(id),

  address_key text NOT NULL,
  gross_amount_cents bigint NOT NULL,
  provider_fee_cents bigint NOT NULL DEFAULT 0,
  platform_fee_cents bigint NOT NULL DEFAULT 0,
  net_amount_cents bigint NOT NULL,
  effective_at timestamptz,
  classification temporary_pix_receipt_classification NOT NULL,
  raw_transaction jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX temp_pix_receipts_user_idx ON temporary_pix_key_receipts (user_id, created_at);
CREATE INDEX temp_pix_receipts_key_idx ON temporary_pix_key_receipts (address_key, created_at);
CREATE INDEX temp_pix_receipts_needs_credit_idx ON temporary_pix_key_receipts (transacao_id);

ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS temp_pix_key_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS temp_pix_key_last_create_attempt_at timestamptz;
