CREATE TABLE IF NOT EXISTS tutorial_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tutorial_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES tutorial_modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  youtube_id text NOT NULL,
  duration_seconds integer,
  thumb_asset_id uuid REFERENCES link_assets(id),
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tutorial_videos_module_idx ON tutorial_videos (module_id, sort_order);

CREATE TABLE IF NOT EXISTS tutorial_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES tutorial_videos(id) ON DELETE CASCADE,
  watched boolean NOT NULL DEFAULT false,
  seconds integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);
