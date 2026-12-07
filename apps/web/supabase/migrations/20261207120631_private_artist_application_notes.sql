create table public.artist_application_notes (
  artist_id uuid primary key references public.artists(id) on delete cascade,
  notes text not null check (char_length(notes) between 1 and 2000)
);
alter table public.artist_application_notes enable row level security;
revoke all on public.artist_application_notes from public, anon, authenticated;
grant select, insert, update, delete on public.artist_application_notes to service_role;
