# Backup, recovery, retention
- Check your Supabase plan: daily backups are included on Pro and above; Point-in-Time Recovery is a paid add-on. Free projects have NO automatic backups. Do not assume PITR.
- Always: weekly `pg_dump` (connection string from Supabase > Database) stored off-platform and encrypted; also before every migration. Test a restore into a scratch project quarterly.
- Migration rollback: migrations are additive and idempotent; take a dump, apply to staging first; to roll back restore the dump (financial tables are append-only so never hand-delete rows).
- Retention: transactions, rate history, audit_log, account_audit, security_events are never deleted by the app (triggers block UPDATE/DELETE). Keep at least 8 years for financial records unless your accountant says otherwise; archive by export, not deletion.
- Monitoring: Admin Dashboard > Security (failed logins, throttling, token failures); `select * from v_failed_operations` in the SQL editor; Supabase Dashboard > Logs > Edge Functions for 5xx.
