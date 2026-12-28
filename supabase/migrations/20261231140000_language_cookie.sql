-- Every page now arrives in the language of its visitor. A choice other than
-- the language of the browser is remembered in a cookie, which the privacy
-- policy names from version 2027-01-03 on.

begin;

set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-03', true);

commit;
