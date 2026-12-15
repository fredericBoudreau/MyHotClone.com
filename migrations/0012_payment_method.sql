create table if not exists payment_method (
  user_id text primary key references "user"(id) on delete cascade,
  brand text not null,
  last4 text not null,
  exp_month integer not null,
  exp_year integer not null,
  holder text not null
);
