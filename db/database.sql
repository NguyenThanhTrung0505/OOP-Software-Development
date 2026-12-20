CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS timescaledb WITH SCHEMA public;

CREATE SCHEMA IF NOT EXISTS cronks_core;
CREATE SCHEMA IF NOT EXISTS cronks_iot;

SET search_path TO cronks_core, cronks_iot, public;

BEGIN;
-- ===== ENUMS =====
CREATE TYPE cronks_core.user_role AS ENUM ('player','farmer','admin');
CREATE TYPE cronks_core.user_status AS ENUM ('pending','active','locked');
CREATE TYPE cronks_core.auth_provider AS ENUM ('google');
CREATE TYPE cronks_core.otp_purpose AS ENUM ('register','login','reset_password','change_email');
CREATE TYPE cronks_core.item_kind AS ENUM ('seed','produce');
CREATE TYPE cronks_core.vplot_status AS ENUM ('empty','growing','harvestable','withered');
CREATE TYPE cronks_core.farm_action_type AS ENUM ('plant','water','harvest','clear','fertilize');
CREATE TYPE cronks_core.quest_repeat_type AS ENUM ('once','daily','weekly');
CREATE TYPE cronks_core.quest_status AS ENUM ('in_progress','completed','claimed');
CREATE TYPE cronks_core.ledger_reason AS ENUM ('harvest_sale','quest_reward','seed_purchase','fertilize_cost','market_buy','market_sell','market_fee','redemption','refund','admin_adjust','welcome_bonus');
CREATE TYPE cronks_core.xp_reason AS ENUM ('quest_reward','admin_adjust');
CREATE TYPE cronks_core.inventory_reason AS ENUM ('harvest','seed_purchase','produce_sale','plant','quest_reward','market_list','market_cancel','market_expire','market_buy','redemption','refund','admin_adjust');
CREATE TYPE cronks_core.pplot_status AS ENUM ('active','inactive');
CREATE TYPE cronks_core.device_status AS ENUM ('online','offline','disabled','error');
CREATE TYPE cronks_core.batch_status AS ENUM ('planned','growing','harvested','failed');
CREATE TYPE cronks_core.redemption_status AS ENUM ('pending','approved','rejected','packing','shipping','delivered','cancelled');
CREATE TYPE cronks_core.stock_move_type AS ENUM ('restock','reserve','release','deduct','adjust');
CREATE TYPE cronks_core.listing_status AS ENUM ('open','sold','cancelled','expired');
CREATE TYPE cronks_core.price_source AS ENUM ('algorithm','ai','fallback','admin');
CREATE TYPE cronks_core.ai_rec_type AS ENUM ('crop_recommendation','pricing','farming_tip','trade_advice');
CREATE TYPE cronks_core.notification_type AS ENUM ('redemption_update','listing_sold','quest_completed','sensor_alert','system');
CREATE TYPE cronks_core.guide_audience AS ENUM ('all','player','farmer','admin');
CREATE TYPE cronks_core.sensor_metric AS ENUM ('temperature','humidity','soil_moisture','light','ph','ec');
CREATE TYPE cronks_core.alert_level AS ENUM ('warn','critical');
CREATE TYPE cronks_core.sync_effect_type AS ENUM ('health_penalty','health_recovery','growth_delay','withered');

-- ===== 1. AUTH & USERS =====
CREATE TABLE cronks_core.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(50) NOT NULL UNIQUE,
  email public.citext NOT NULL UNIQUE,
  email_verified_at timestamptz, 
  password_hash text, 
  role user_role NOT NULL DEFAULT 'player',
  status user_status NOT NULL DEFAULT 'pending',
  failed_login_attempts smallint NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until timestamptz,
  lock_reason text,
  full_name varchar(100),
  phone varchar(20),
  last_login_at timestamptz,
  deleted_at timestamptz, 
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cronks_core.refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  replaced_by_id uuid REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  token_hash text NOT NULL UNIQUE,
  user_agent text,
  ip_address inet,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_family ON refresh_tokens(family_id);
CREATE INDEX idx_refresh_user_active ON refresh_tokens(user_id) WHERE revoked_at IS NULL;

CREATE TABLE cronks_core.password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_pwreset_user ON password_reset_tokens(user_id, expires_at);

CREATE TABLE cronks_core.device_push_tokens ( 
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform varchar(20) NOT NULL,
  app_version varchar(20),
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_push_user ON device_push_tokens(user_id);

CREATE TABLE cronks_core.user_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider auth_provider NOT NULL,
  provider_user_id varchar(100) NOT NULL, 
  email public.citext,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  UNIQUE (provider, provider_user_id)
);
CREATE INDEX idx_identity_user ON user_identities(user_id);

CREATE TABLE cronks_core.email_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  email public.citext NOT NULL,
  purpose otp_purpose NOT NULL,
  code_hash text NOT NULL,  
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_otp_lookup ON email_otps(email, purpose, created_at);
CREATE UNIQUE INDEX uq_otp_active ON email_otps(email, purpose) WHERE consumed_at IS NULL;

-- ===== 2. CATALOG =====
CREATE TABLE cronks_core.crop_catalog (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE,
  name varchar(100) NOT NULL,
  description text,
  icon_url text,
  seed_price integer NOT NULL,
  base_sell_price integer NOT NULL,
  growth_minutes integer NOT NULL,
  water_interval_min integer NOT NULL,
  yield_min integer NOT NULL DEFAULT 1,
  yield_max integer NOT NULL DEFAULT 1,
  unlock_level integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (yield_min >= 1 AND yield_max >= yield_min AND growth_minutes > 0 AND water_interval_min > 0
         AND seed_price >= 0 AND base_sell_price >= 0 AND unlock_level >= 1)
);

CREATE TABLE cronks_core.crop_growth_stages (  
  crop_id integer NOT NULL REFERENCES crop_catalog(id) ON DELETE CASCADE,
  stage_no smallint NOT NULL CHECK (stage_no >= 1),
  name varchar(50) NOT NULL,
  start_pct numeric(5,2) NOT NULL CHECK (start_pct BETWEEN 0 AND 100),
  prefab_key varchar(100),
  image_url text,
  PRIMARY KEY (crop_id, stage_no),
  CONSTRAINT uq_crop_growth_stage_pct UNIQUE (crop_id, start_pct)
);

CREATE TABLE cronks_core.sensor_thresholds (
  id serial PRIMARY KEY,
  crop_id integer NOT NULL REFERENCES crop_catalog(id) ON DELETE CASCADE,
  metric sensor_metric NOT NULL,
  unit varchar(16) NOT NULL,
  ok_min numeric(8,2) NOT NULL,
  ok_max numeric(8,2) NOT NULL,
  warn_min numeric(8,2),
  warn_max numeric(8,2),
  UNIQUE (crop_id, metric),
  CHECK (ok_min < ok_max AND (warn_min IS NULL) = (warn_max IS NULL)
         AND (warn_min IS NULL OR (warn_min <= ok_min AND warn_max >= ok_max)))
);

CREATE TABLE cronks_core.game_config (
  key varchar(80) PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ===== 3. NÔNG TRẠI THẬT & IoT REGISTRY =====
CREATE TABLE cronks_core.physical_plots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL UNIQUE,
  name varchar(100) NOT NULL,
  farmer_id uuid REFERENCES users(id) ON DELETE SET NULL,
  location_desc text,
  image_url text,
  image_updated_at timestamptz,
  latitude numeric(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
  area_m2 numeric(10,2) CHECK (area_m2 > 0),
  status pplot_status NOT NULL DEFAULT 'active',
  allow_virtual_link boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cronks_core.iot_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_code varchar(80) NOT NULL UNIQUE,
  external_id varchar(120),
  physical_plot_id uuid REFERENCES physical_plots(id) ON DELETE SET NULL,
  name varchar(100),
  device_type varchar(40) NOT NULL DEFAULT 'sensor_node',
  metrics sensor_metric[] NOT NULL DEFAULT '{}',
  status device_status NOT NULL DEFAULT 'offline',
  last_seen_at timestamptz,
  settings jsonb NOT NULL DEFAULT '{}', 
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_devices_plot ON iot_devices(physical_plot_id);

CREATE TABLE cronks_core.crop_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  physical_plot_id uuid NOT NULL REFERENCES physical_plots(id) ON DELETE RESTRICT,
  crop_id integer NOT NULL REFERENCES crop_catalog(id),
  batch_code varchar(50) NOT NULL UNIQUE,
  planting_date date NOT NULL,
  expected_harvest_date date,
  expected_yield numeric(12,2) CHECK (expected_yield >= 0),
  yield_unit varchar(16) NOT NULL DEFAULT 'kg',
  status batch_status NOT NULL DEFAULT 'planned',
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_harvest_date IS NULL OR expected_harvest_date >= planting_date)
);
CREATE INDEX idx_batches_plot ON crop_batches(physical_plot_id, status);
CREATE UNIQUE INDEX uq_batch_growing_per_plot ON crop_batches(physical_plot_id) WHERE status = 'growing';

CREATE TABLE cronks_core.crop_production_records (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  batch_id uuid NOT NULL REFERENCES crop_batches(id) ON DELETE RESTRICT,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  harvested_qty numeric(12,2) NOT NULL CHECK (harvested_qty >= 0),
  unit varchar(16) NOT NULL DEFAULT 'kg',
  quality_grade varchar(10),
  note text,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_prod_batch ON crop_production_records(batch_id, recorded_at);

-- ===== 4. GAME =====
CREATE TABLE cronks_core.player_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name varchar(50) NOT NULL,
  avatar_key varchar(60),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  xp bigint NOT NULL DEFAULT 0 CHECK (xp >= 0),
  coins bigint NOT NULL DEFAULT 0 CHECK (coins >= 0),
  total_playtime_sec bigint NOT NULL DEFAULT 0 CHECK (total_playtime_sec >= 0),
  tutorial_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cronks_core.game_progress (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL DEFAULT '{}',
  client_time timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cronks_core.player_sessions (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_heartbeat_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz CHECK (ended_at >= started_at),
  platform varchar(20),
  app_version varchar(20)
);
CREATE INDEX idx_sessions_user ON player_sessions(user_id, started_at);

CREATE TABLE cronks_core.virtual_plots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot_index smallint NOT NULL CHECK (slot_index >= 0),
  physical_plot_id uuid REFERENCES physical_plots(id) ON DELETE SET NULL,
  crop_id integer REFERENCES crop_catalog(id),
  status vplot_status NOT NULL DEFAULT 'empty',
  planted_at timestamptz,
  stage_no smallint,
  water_level numeric(5,2) NOT NULL DEFAULT 0 CHECK (water_level BETWEEN 0 AND 100),
  health numeric(5,2) NOT NULL DEFAULT 100 CHECK (health BETWEEN 0 AND 100),
  delay_minutes integer NOT NULL DEFAULT 0 CHECK (delay_minutes >= 0),
  last_watered_at timestamptz,
  harvest_ready_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slot_index)
);
CREATE INDEX idx_vplots_physical ON virtual_plots(physical_plot_id);

CREATE TABLE cronks_core.player_inventory (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind item_kind NOT NULL,
  crop_id integer NOT NULL REFERENCES crop_catalog(id),
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, crop_id)
);

CREATE TABLE cronks_core.inventory_ledger (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  kind item_kind NOT NULL,
  crop_id integer NOT NULL REFERENCES crop_catalog(id),
  delta integer NOT NULL CHECK (delta <> 0),
  quantity_after integer NOT NULL CHECK (quantity_after >= 0),
  reason inventory_reason NOT NULL,
  ref_type varchar(30),
  ref_id varchar(64),
  idempotency_key varchar(80) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key, kind, crop_id)
);
CREATE INDEX idx_invledger_user ON inventory_ledger(user_id, created_at);
CREATE INDEX idx_invledger_item ON inventory_ledger(user_id, kind, crop_id, created_at);

CREATE TABLE cronks_core.farming_actions (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  virtual_plot_id uuid REFERENCES virtual_plots(id) ON DELETE SET NULL,
  action farm_action_type NOT NULL,
  crop_id integer REFERENCES crop_catalog(id),
  quantity integer CHECK (quantity >= 0),
  payload jsonb NOT NULL DEFAULT '{}',
  idempotency_key varchar(80) NOT NULL,
  client_time timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX idx_actions_user ON farming_actions(user_id, created_at);

CREATE TABLE cronks_core.quest_templates (
  id serial PRIMARY KEY,
  code varchar(50) NOT NULL UNIQUE,
  title varchar(150) NOT NULL,
  description text,
  npc_code varchar(50),
  repeat_type quest_repeat_type NOT NULL DEFAULT 'once',
  goal_action farm_action_type NOT NULL,
  goal_crop_id integer REFERENCES crop_catalog(id),
  goal_quantity integer NOT NULL CHECK (goal_quantity > 0),
  reward_coins integer NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  reward_xp integer NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  reward_item_kind item_kind,
  reward_item_crop_id integer REFERENCES crop_catalog(id),
  reward_item_qty integer NOT NULL DEFAULT 0 CHECK (reward_item_qty >= 0),
  min_level integer NOT NULL DEFAULT 1 CHECK (min_level >= 1),
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((reward_item_qty = 0 AND reward_item_kind IS NULL AND reward_item_crop_id IS NULL)
      OR (reward_item_qty > 0 AND reward_item_kind IS NOT NULL AND reward_item_crop_id IS NOT NULL))
);

CREATE TABLE cronks_core.player_quests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id integer NOT NULL REFERENCES quest_templates(id),
  cycle_key varchar(20) NOT NULL DEFAULT 'once',
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
  status quest_status NOT NULL DEFAULT 'in_progress',
  accepted_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  claimed_at timestamptz,
  UNIQUE (user_id, quest_id, cycle_key)
);
CREATE INDEX idx_pquests_status ON player_quests(user_id, status);

CREATE TABLE cronks_core.coin_ledger (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount bigint NOT NULL CHECK (amount <> 0),
  balance_after bigint NOT NULL CHECK (balance_after >= 0),
  reason ledger_reason NOT NULL,
  ref_type varchar(30),
  ref_id varchar(64),
  idempotency_key varchar(80) NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX idx_ledger_user ON coin_ledger(user_id, created_at);

CREATE TABLE cronks_core.xp_ledger (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount bigint NOT NULL CHECK (amount <> 0),
  xp_after bigint NOT NULL CHECK (xp_after >= 0),
  level_before integer NOT NULL CHECK (level_before >= 1),
  level_after integer NOT NULL CHECK (level_after >= 1),
  reason xp_reason NOT NULL,
  ref_type varchar(30),
  ref_id varchar(64),
  idempotency_key varchar(80) NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX idx_xpledger_user ON xp_ledger(user_id, created_at);

-- ===== 5. NÔNG SẢN THẬT & ĐỔI QUÀ =====
CREATE SEQUENCE cronks_core.redemption_order_seq;

CREATE TABLE cronks_core.physical_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku varchar(40) NOT NULL UNIQUE,
  name varchar(150) NOT NULL,
  description text,
  crop_id integer REFERENCES crop_catalog(id),
  crop_batch_id uuid REFERENCES crop_batches(id) ON DELETE SET NULL,
  image_url text,
  unit varchar(16) NOT NULL DEFAULT 'kg',
  stock_qty numeric(12,2) NOT NULL DEFAULT 0,
  reserved_qty numeric(12,2) NOT NULL DEFAULT 0,
  is_available boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (stock_qty >= 0 AND reserved_qty >= 0 AND reserved_qty <= stock_qty)
);

CREATE TABLE cronks_core.reward_rules (
  id serial PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES physical_products(id) ON DELETE CASCADE,
  coin_cost integer NOT NULL DEFAULT 0 CHECK (coin_cost >= 0),
  required_crop_id integer REFERENCES crop_catalog(id),
  required_crop_qty integer NOT NULL DEFAULT 0 CHECK (required_crop_qty >= 0),
  min_level integer NOT NULL DEFAULT 1 CHECK (min_level >= 1),
  max_qty_per_request integer NOT NULL DEFAULT 1 CHECK (max_qty_per_request > 0),
  max_requests_per_user_per_month integer CHECK (max_requests_per_user_per_month > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (coin_cost > 0 OR required_crop_qty > 0),
  CHECK (
    (required_crop_qty = 0 AND required_crop_id IS NULL)
    OR (required_crop_qty > 0 AND required_crop_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX uq_reward_rule_active ON reward_rules(product_id) WHERE is_active;

CREATE TABLE cronks_core.redemption_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code varchar(24) NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES physical_products(id) ON DELETE RESTRICT,
  product_name varchar(150) NOT NULL,
  product_image_url text,
  unit varchar(16) NOT NULL,
  rule_id integer REFERENCES reward_rules(id) ON DELETE SET NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  coin_cost bigint NOT NULL DEFAULT 0 CHECK (coin_cost >= 0),
  crop_cost_id integer REFERENCES crop_catalog(id),
  crop_cost_qty integer NOT NULL DEFAULT 0 CHECK (crop_cost_qty >= 0),
  status redemption_status NOT NULL DEFAULT 'pending',
  receiver_name varchar(100) NOT NULL,
  receiver_phone varchar(20) NOT NULL,
  delivery_address text NOT NULL,
  delivery_note text,
  carrier varchar(60),
  tracking_code varchar(60),
  expected_delivery_at date,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reject_reason text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  idempotency_key varchar(80) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  CONSTRAINT chk_redemption_crop_cost CHECK (
    (crop_cost_qty = 0 AND crop_cost_id IS NULL)
    OR (crop_cost_qty > 0 AND crop_cost_id IS NOT NULL)
  ),
  CONSTRAINT chk_redemption_nonzero_cost CHECK (coin_cost > 0 OR crop_cost_qty > 0)
);
CREATE INDEX idx_redeem_status ON redemption_requests(status, created_at);
CREATE INDEX idx_redeem_user ON redemption_requests(user_id, created_at);
CREATE INDEX idx_redeem_user_status ON redemption_requests(user_id, status, created_at);

CREATE TABLE cronks_core.redemption_status_history (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  redemption_id uuid NOT NULL REFERENCES redemption_requests(id) ON DELETE RESTRICT,
  from_status redemption_status,
  to_status redemption_status NOT NULL,
  changed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_redeem_hist ON redemption_status_history(redemption_id, created_at);

CREATE TABLE cronks_core.product_stock_movements (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES physical_products(id) ON DELETE RESTRICT,
  move_type stock_move_type NOT NULL,
  quantity numeric(12,2) NOT NULL,
  redemption_id uuid REFERENCES redemption_requests(id) ON DELETE RESTRICT,
  production_record_id bigint REFERENCES crop_production_records(id) ON DELETE RESTRICT,
  note text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity <> 0 AND (move_type = 'adjust' OR quantity > 0))
);
CREATE INDEX idx_stockmv_product ON product_stock_movements(product_id, created_at);

-- ===== 6. MARKETPLACE =====
CREATE TABLE cronks_core.market_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  crop_id integer NOT NULL REFERENCES crop_catalog(id),
  quantity_total integer NOT NULL CHECK (quantity_total > 0),
  quantity_remaining integer NOT NULL,
  unit_price integer NOT NULL CHECK (unit_price > 0),
  status listing_status NOT NULL DEFAULT 'open',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity_remaining BETWEEN 0 AND quantity_total),
  CONSTRAINT chk_market_listings_status_quantity CHECK (
    (status = 'open' AND quantity_remaining > 0)
    OR (status = 'sold' AND quantity_remaining = 0)
    OR status IN ('cancelled', 'expired')
  )
);
CREATE INDEX idx_listings_seller ON market_listings(seller_id, created_at);
CREATE INDEX idx_listings_expiry ON market_listings(status, expires_at);
CREATE INDEX idx_listings_open ON market_listings(crop_id, unit_price) WHERE status = 'open';

CREATE TABLE cronks_core.market_trades (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  listing_id uuid NOT NULL REFERENCES market_listings(id) ON DELETE RESTRICT,
  buyer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  crop_id integer NOT NULL REFERENCES crop_catalog(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price integer NOT NULL CHECK (unit_price > 0),
  total_price bigint NOT NULL,
  fee bigint NOT NULL DEFAULT 0,
  idempotency_key varchar(80) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (buyer_id, idempotency_key),
  CHECK (seller_id <> buyer_id),
  CHECK (total_price = quantity::bigint * unit_price),
  CHECK (fee BETWEEN 0 AND total_price)
);
CREATE INDEX idx_trades_buyer ON market_trades(buyer_id, created_at);
CREATE INDEX idx_trades_seller ON market_trades(seller_id, created_at);
CREATE INDEX idx_trades_crop ON market_trades(crop_id, created_at);

CREATE TABLE cronks_core.market_price_snapshots (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  crop_id integer NOT NULL REFERENCES crop_catalog(id),
  computed_at timestamptz NOT NULL DEFAULT now(),
  base_price integer NOT NULL CHECK (base_price >= 0),
  dynamic_price integer NOT NULL CHECK (dynamic_price >= 0),
  supply_qty integer NOT NULL DEFAULT 0 CHECK (supply_qty >= 0),
  demand_qty integer NOT NULL DEFAULT 0 CHECK (demand_qty >= 0),
  source price_source NOT NULL DEFAULT 'algorithm',
  details jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX idx_price_crop_time ON market_price_snapshots(crop_id, computed_at);

-- ===== 7. IoT <-> GAME SYNC =====
CREATE TABLE cronks_core.sensor_alerts (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  physical_plot_id uuid NOT NULL REFERENCES physical_plots(id) ON DELETE RESTRICT,
  device_id uuid REFERENCES iot_devices(id) ON DELETE SET NULL,
  crop_id integer REFERENCES crop_catalog(id) ON DELETE SET NULL,
  threshold_id integer REFERENCES sensor_thresholds(id) ON DELETE SET NULL,
  metric sensor_metric NOT NULL,
  level alert_level NOT NULL,
  value_at_start double precision NOT NULL CHECK (
    value_at_start > '-Infinity'::double precision
    AND value_at_start < 'Infinity'::double precision
  ),
  last_value double precision CHECK (
    last_value IS NULL OR (
      last_value > '-Infinity'::double precision
      AND last_value < 'Infinity'::double precision
    )
  ),
  started_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_alerts_plot ON sensor_alerts(physical_plot_id, started_at);
CREATE INDEX idx_alerts_level ON sensor_alerts(level, started_at);
CREATE UNIQUE INDEX uq_alert_open ON sensor_alerts(physical_plot_id, metric) WHERE resolved_at IS NULL;

CREATE TABLE cronks_core.plot_sync_events ( 
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  virtual_plot_id uuid NOT NULL REFERENCES virtual_plots(id) ON DELETE CASCADE,
  physical_plot_id uuid NOT NULL REFERENCES physical_plots(id) ON DELETE RESTRICT,
  alert_id bigint REFERENCES sensor_alerts(id) ON DELETE SET NULL,
  metric sensor_metric,
  sensor_value double precision CHECK (
    sensor_value IS NULL OR (
      sensor_value > '-Infinity'::double precision
      AND sensor_value < 'Infinity'::double precision
    )
  ),
  effect sync_effect_type NOT NULL,
  health_before numeric(5,2) CHECK (health_before BETWEEN 0 AND 100),
  health_after numeric(5,2) CHECK (health_after BETWEEN 0 AND 100),
  rule_key varchar(60) NOT NULL,
  tick_key varchar(80) NOT NULL,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (virtual_plot_id, tick_key)
);
CREATE INDEX idx_syncev_vplot ON plot_sync_events(virtual_plot_id, created_at);
CREATE INDEX idx_syncev_pplot ON plot_sync_events(physical_plot_id, created_at);

-- ===== 8. AI LOG, AUDIT, NOTIFICATIONS, GUIDES =====
CREATE TABLE cronks_core.ai_recommendations (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rec_type ai_rec_type NOT NULL,
  input_context jsonb NOT NULL,
  output jsonb NOT NULL,
  model varchar(60),
  latency_ms integer CHECK (latency_ms >= 0),
  is_fallback boolean NOT NULL DEFAULT false,
  accepted boolean,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_airec_user ON ai_recommendations(user_id, created_at);
CREATE INDEX idx_airec_type ON ai_recommendations(rec_type, created_at);

CREATE TABLE cronks_core.audit_logs (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_role user_role,
  action varchar(60) NOT NULL,
  entity_type varchar(40) NOT NULL,
  entity_id varchar(64),
  old_value jsonb,
  new_value jsonb,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at);
CREATE INDEX idx_audit_actor ON audit_logs(actor_id, created_at);

CREATE TABLE cronks_core.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title varchar(150) NOT NULL,
  body text,
  payload jsonb NOT NULL DEFAULT '{}',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_user ON notifications(user_id, created_at);
CREATE INDEX idx_notif_unread ON notifications(user_id, created_at) WHERE read_at IS NULL;

CREATE TABLE cronks_core.guide_articles (
  id serial PRIMARY KEY,
  slug varchar(80) NOT NULL UNIQUE,
  category varchar(40) NOT NULL,
  audience guide_audience NOT NULL DEFAULT 'all',
  context_key varchar(60),
  title varchar(150) NOT NULL,
  summary varchar(300),
  body text NOT NULL,                       
  image_url text,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_guides_category ON guide_articles(category, sort_order);
CREATE INDEX idx_guides_audience ON guide_articles(audience, is_published);
CREATE INDEX idx_guides_context ON guide_articles(context_key);
CREATE INDEX idx_guides_search ON guide_articles
  USING gin ((title || ' ' || coalesce(summary,'')) public.gin_trgm_ops) WHERE is_published;

-- =====================================================================
-- TRIGGERS TỰ ĐỘNG CẬP NHẬT updated_at (CORE)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  target text;
  target_schema text;
  target_table text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'cronks_core.users',
    'cronks_core.crop_catalog',
    'cronks_core.game_config',
    'cronks_core.physical_plots',
    'cronks_core.iot_devices',
    'cronks_core.crop_batches',
    'cronks_core.player_profiles',
    'cronks_core.game_progress',
    'cronks_core.virtual_plots',
    'cronks_core.player_inventory',
    'cronks_core.quest_templates',
    'cronks_core.physical_products',
    'cronks_core.redemption_requests',
    'cronks_core.market_listings',
    'cronks_core.guide_articles'
  ]
  LOOP
    target_schema := split_part(target, '.', 1);
    target_table := split_part(target, '.', 2);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON %I.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      'trg_' || target_table || '_updated_at',
      target_schema,
      target_table
    );
  END LOOP;
END;
$$;


COMMIT;

-- =====================================================================
-- IoT schema objects (5 tables + 3 enums)
-- =====================================================================
BEGIN;

CREATE TYPE cronks_iot.reading_quality AS ENUM ('good','suspect','estimated');
CREATE TYPE cronks_iot.ingest_error_type AS ENUM ('invalid_json','schema_error','out_of_range','duplicate','unknown_device','unmapped_plot','stale','other');
CREATE TYPE cronks_iot.sync_status AS ENUM ('ok','degraded','down');

CREATE TABLE cronks_iot.sensor_readings (
  time timestamptz NOT NULL,
  device_id uuid NOT NULL,
  physical_plot_id uuid,
  metric cronks_core.sensor_metric NOT NULL,
  value double precision NOT NULL CHECK (
    value > '-Infinity'::double precision AND value < 'Infinity'::double precision
  ),
  unit varchar(16) NOT NULL,
  quality cronks_iot.reading_quality NOT NULL DEFAULT 'good',
  msg_id text,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, metric, time)
);

CREATE TABLE cronks_iot.sensor_latest (
  device_id uuid NOT NULL REFERENCES cronks_core.iot_devices(id) ON DELETE CASCADE,
  metric cronks_core.sensor_metric NOT NULL,
  physical_plot_id uuid REFERENCES cronks_core.physical_plots(id) ON DELETE SET NULL,
  value double precision NOT NULL CHECK (
    value > '-Infinity'::double precision AND value < 'Infinity'::double precision
  ),
  unit varchar(16) NOT NULL,
  measured_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, metric)
);
CREATE INDEX idx_latest_plot ON cronks_iot.sensor_latest(physical_plot_id);

CREATE TABLE cronks_iot.device_status_events (
  time timestamptz NOT NULL DEFAULT now(),
  device_id uuid NOT NULL,
  status cronks_core.device_status NOT NULL,
  detail text,
  PRIMARY KEY (device_id, time)
);

CREATE TABLE cronks_iot.ingestion_errors (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  source varchar(30) NOT NULL DEFAULT 'mqtt',
  topic text,
  device_code varchar(80),
  error_type cronks_iot.ingest_error_type NOT NULL,
  detail text,
  raw_payload text
);
CREATE INDEX idx_ingest_err_time ON cronks_iot.ingestion_errors(received_at);
CREATE INDEX idx_ingest_err_type ON cronks_iot.ingestion_errors(error_type, received_at);

CREATE TABLE cronks_iot.iot_sync_state (
  source varchar(30) NOT NULL,
  stream_key varchar(80) NOT NULL DEFAULT 'default',
  last_cursor text,
  last_message_at timestamptz,
  last_synced_at timestamptz,
  status cronks_iot.sync_status NOT NULL DEFAULT 'ok',
  consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, stream_key)
);

CREATE TRIGGER trg_iot_sync_state_updated_at
  BEFORE UPDATE ON cronks_iot.iot_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMIT;

-- >>> TIMESCALE
SELECT public.create_hypertable('cronks_iot.sensor_readings'::regclass, 'time',
  chunk_time_interval => INTERVAL '7 days', if_not_exists => TRUE);
SELECT public.create_hypertable('cronks_iot.device_status_events'::regclass, 'time',
  chunk_time_interval => INTERVAL '30 days', if_not_exists => TRUE);
CREATE INDEX idx_readings_plot ON cronks_iot.sensor_readings(physical_plot_id, metric, time);

ALTER TABLE cronks_iot.sensor_readings SET (timescaledb.compress,
  timescaledb.compress_segmentby = 'device_id, metric',
  timescaledb.compress_orderby = 'time DESC');
SELECT public.add_compression_policy('cronks_iot.sensor_readings'::regclass,
  compress_after => INTERVAL '14 days', if_not_exists => TRUE);
SELECT public.add_retention_policy('cronks_iot.sensor_readings'::regclass,
  drop_after => INTERVAL '2 years', if_not_exists => TRUE);
SELECT public.add_retention_policy('cronks_iot.device_status_events'::regclass,
  drop_after => INTERVAL '1 year', if_not_exists => TRUE);

CREATE MATERIALIZED VIEW cronks_iot.sensor_hourly
WITH (timescaledb.continuous, timescaledb.materialized_only = false) AS
SELECT public.time_bucket(INTERVAL '1 hour', time) AS bucket, device_id, physical_plot_id, metric,
       avg(value) AS avg_value, min(value) AS min_value, max(value) AS max_value, count(*) AS samples
FROM cronks_iot.sensor_readings
GROUP BY bucket, device_id, physical_plot_id, metric
WITH NO DATA;

CREATE MATERIALIZED VIEW cronks_iot.sensor_daily
WITH (timescaledb.continuous, timescaledb.materialized_only = false) AS
SELECT public.time_bucket(INTERVAL '1 day', time, 'Asia/Ho_Chi_Minh') AS bucket, device_id, physical_plot_id, metric,
       avg(value) AS avg_value, min(value) AS min_value, max(value) AS max_value, count(*) AS samples
FROM cronks_iot.sensor_readings
GROUP BY 1, device_id, physical_plot_id, metric
WITH NO DATA;

SELECT public.add_continuous_aggregate_policy('cronks_iot.sensor_hourly',
  start_offset => INTERVAL '3 days', end_offset => INTERVAL '1 hour', schedule_interval => INTERVAL '1 hour');
SELECT public.add_continuous_aggregate_policy('cronks_iot.sensor_daily',
  start_offset => INTERVAL '7 days', end_offset => INTERVAL '1 day', schedule_interval => INTERVAL '1 day');

RESET search_path;
