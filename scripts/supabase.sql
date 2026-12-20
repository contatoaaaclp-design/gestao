-- Run once in the Supabase SQL editor. No public policies are granted.
insert into storage.buckets (id, name, public, file_size_limit)
values ('gestao', 'gestao', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;
-- The backend uses its server-only service role. Anonymous and authenticated
-- Supabase clients must not receive policies for this bucket.
