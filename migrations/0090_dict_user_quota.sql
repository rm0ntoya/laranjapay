CREATE TABLE IF NOT EXISTS dict_user_daily_quota (
  user_id text NOT NULL,
  date date NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);
