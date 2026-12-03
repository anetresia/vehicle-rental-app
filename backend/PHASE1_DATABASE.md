# Phase 1 database runbook

The checked-in baseline is Alembic revision c25eaf839111. Revision 6c4ad79ee240
changes the three LKR amount columns to DECIMAL(14, 2). It does not perform
currency conversion, recalculate booking totals, or rewrite timestamps. MySQL
can round stored amounts when changing scale. Existing datetime values remain
as stored. New bookings use Colombo wall timestamps, with offset-aware input
converted to Colombo and date-only or naive input interpreted in Colombo.

## Separate approvals

Obtain permission for read-only inspection of the application database before
validating the runbook against that database. Confirm the revision, storage
engine, transaction isolation, column definitions and indexes from metadata.
InnoDB row locks are required. Inspect historical date conventions using
operator records and read-only samples. Check overlapping confirmed/active
rows, malformed intervals, invalid states and amount rounding or overflow.
Report anomalies and agree on handling before proceeding.

## Backup and restore

Have the operator designate an access-controlled backup destination outside Git.
Use the approved MySQL backup procedure with a protected client configuration.
Take a consistent snapshot that includes schema, data and the Alembic revision.
Confirm that the backup is readable and restore it to a designated isolated
environment. Compare revision, row counts, foreign keys and sampled amounts.
Record the recovery time and keep the snapshot through the rollback window.

## Rehearsal

On the explicitly approved restored copy, quantify differences between original
amounts and DECIMAL(14, 2) amounts. Review all rounding, check value ranges and
confirm MySQL strict mode before approving any production change. Rehearse the
revision, verify the three column definitions and compare before and after
row counts, foreign keys, timestamps and amounts. Run the application smoke
tests on the restored copy. Run the independent concurrency suite only against
a second, empty disposable database.

Run database-free tests with the existing Python environment:

    python -B -m unittest discover -s backend/tests

The MySQL suite is skipped by default. After explicit approval, supply the
dedicated URL through protected environment configuration as
RENTAL_TEST_MYSQL_URL and opt in with RENTAL_APPROVE_DISPOSABLE_MYSQL=yes.
Use an empty MySQL database whose name starts with rental_test_ and a dedicated
user with privileges limited to that database. The suite creates tables and
fixtures and leaves them for inspection, so each run needs a fresh database.

## Rollback

Schedule maintenance and suspend writes before taking the cutover snapshot.
Coordinate the app release and revision. MySQL schema changes can implicitly
commit, so partial completion is possible. If validation fails, keep writes
suspended, restore the verified pre-change snapshot or cut back to the prior
database, restore the prior app version, and verify read and write behavior
before reopening traffic. The downgrade restores column types only. It cannot
recover original values after rounding.

## Administrator provisioning

Supply RENTAL_ADMIN_EMAIL, RENTAL_ADMIN_PASSWORD, RENTAL_ADMIN_NAME and
RENTAL_ADMIN_PHONE through the approved secret mechanism. Run
python -m backend.seed only when authorized to provision a new account.
The password must contain 16 to 128 characters and the script will not
overwrite an existing account.

The login limiter is local to one worker. Configure shared gateway throttling
before deploying multiple workers. Browser logout or expiration removes the
local token. Existing tokens continue to expire according to the JWT settings.
