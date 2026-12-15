-- One-time reset. Keeps the two admin accounts and clears everyone else,
-- plus admin photos, follows, messages, and sessions.
delete from follow;
delete from notification;
delete from direct_message;
delete from payment_method;
delete from "session";
delete from "verification";

do $$
begin
  if to_regclass('public.pending_signup') is not null then
    delete from pending_signup;
  end if;
  if to_regclass('public.pending_reset') is not null then
    delete from pending_reset;
  end if;
end $$;

delete from "user"
where lower("email") not in ('admin@kupidz.com', 'admin1@kupidz.com');

update "user"
set
  "image" = null,
  "bio" = null,
  "creator" = false,
  "theme" = null,
  "lang" = null,
  "name" = case when lower("email") = 'admin1@kupidz.com' then 'admin1' else 'admin' end,
  "displayName" = case when lower("email") = 'admin1@kupidz.com' then 'Admin 1' else 'Admin' end
where lower("email") in ('admin@kupidz.com', 'admin1@kupidz.com');
