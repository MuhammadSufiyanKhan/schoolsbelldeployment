-- You can always see the notices you posted, whoever they were addressed to. Before this, a notice for "parents" was hidden from staff,
-- including the person who wrote it, so they could not find it again to check it or delete it.
create policy notices_creator_select on public.notices for select to authenticated
  using (created_by = auth.uid() and school_id = app.school_id());
