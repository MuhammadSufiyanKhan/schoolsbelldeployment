-- The person who posted a notice can delete it (and nobody else). Enforced here in the database, so no screen or API call can get around it.
create policy notices_delete_own on public.notices for delete to authenticated
  using (created_by = auth.uid() and school_id = app.school_id());
-- Posting and deleting notices are recorded in the append-only audit log, like every other change.
create trigger notices_audit after insert or update or delete on public.notices for each row execute function app.audit();
