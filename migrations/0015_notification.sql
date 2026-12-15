create table if not exists notification (
  id text primary key,
  user_id text not null references "user"(id) on delete cascade,
  actor_id text not null references "user"(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  seen boolean not null default false
);

create index if not exists notification_user_idx on notification (user_id, created_at desc);
