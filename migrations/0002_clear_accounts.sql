-- One-time wipe. Applied once on the next publish, then recorded so it never runs again.
delete from "session";
delete from "account";
delete from "verification";
delete from "user";
