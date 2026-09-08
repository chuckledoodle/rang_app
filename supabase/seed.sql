-- Local development only. Runs after migrations on `supabase db reset`.
-- Points the hourly job at the local Edge Function. On the hosted project
-- create the same two secrets once with the real URL and a long random secret.

select vault.create_secret(
  'http://supabase_kong_rang:8000/functions/v1/send-reminders',
  'reminder_job_url'
);
select vault.create_secret('local-dev-job-secret', 'reminder_job_secret');
