delete from pending_signup;
delete from pending_reset;
delete from verification;
delete from session where "userId" not in (
  select id from "user" where lower("email") in ('admin@kupidz.com', 'admin1@kupidz.com')
);
delete from account where "userId" not in (
  select id from "user" where lower("email") in ('admin@kupidz.com', 'admin1@kupidz.com')
);
delete from "user" where lower("email") not in ('admin@kupidz.com', 'admin1@kupidz.com');
