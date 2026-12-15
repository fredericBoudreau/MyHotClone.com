create table if not exists pending_reset (
  email text primary key,
  code_hash text not null,
  reset_token_hash text,
  expires_at timestamptz not null
);
