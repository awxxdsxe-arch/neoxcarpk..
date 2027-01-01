create table if not exists public.private_drive (
  slot integer primary key check (slot = 1),
  room text not null,
  host_key text not null,
  guest_key text,
  pin text,
  setup jsonb not null,
  opened bigint not null,
  start_at bigint not null default 0,
  host_seen bigint not null,
  guest_seen bigint not null default 0,
  host_frame text,
  guest_frame text,
  offer text,
  answer text
);
alter table public.private_drive enable row level security;
revoke all on table public.private_drive from anon, authenticated;
grant all on table public.private_drive to service_role;
