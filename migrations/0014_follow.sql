create table if not exists follow (
  follower_id text not null references "user"(id) on delete cascade,
  following_id text not null references "user"(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id)
);
