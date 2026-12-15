create table if not exists direct_message (
  id text primary key,
  sender_id text not null references "user"(id) on delete cascade,
  recipient_id text not null references "user"(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);

create index if not exists direct_message_recipient_idx on direct_message (recipient_id, created_at desc);
create index if not exists direct_message_sender_idx on direct_message (sender_id, created_at desc);
