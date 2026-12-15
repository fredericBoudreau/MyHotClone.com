create table if not exists pending_signup (
  email text primary key,
  name text not null,
  password_sealed text not null,
  code_hash text not null,
  expires_at timestamptz not null
);
