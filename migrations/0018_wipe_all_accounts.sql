-- Remove every account, including the admin logins.
delete from follow;
delete from notification;
delete from direct_message;
delete from payment_method;
delete from "session";
delete from "account";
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

delete from "user";
