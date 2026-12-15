-- One-time wipe. Runs once on the next publish, then is recorded so it does not run again.
delete from "session";
delete from "account";
delete from "verification";
delete from "user";

do $$
begin
  if to_regclass('public.pending_signup') is not null then
    delete from pending_signup;
  end if;
  if to_regclass('public.pending_reset') is not null then
    delete from pending_reset;
  end if;
end $$;
