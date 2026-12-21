-- ==========================================================
-- Database ZY Clothes (Supabase) — isian Dasbor Admin yang sama di semua perangkat.
-- Jalankan sekali di Supabase → SQL Editor. Aman dijalankan ulang.
--
-- site_data : satu baris per jenis isian (katalog, portofolio, setelan situs).
--             Semua orang boleh membaca; hanya admin yang boleh mengubah.
-- admins    : akun (Authentication → Users) yang boleh mengubah situs.
-- media     : tempat foto (katalog, gantungan, portofolio). Publik untuk dibaca.
-- ==========================================================

create table if not exists public.site_data (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.site_data enable row level security;
alter table public.admins enable row level security;

-- Apakah yang sedang masuk adalah admin? (security definer: daftar admin tidak perlu terbuka)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

grant select on public.site_data to anon, authenticated;
grant insert, update, delete on public.site_data to authenticated;

drop policy if exists "semua boleh membaca" on public.site_data;
create policy "semua boleh membaca" on public.site_data
  for select to anon, authenticated using (true);

drop policy if exists "admin boleh mengubah" on public.site_data;
create policy "admin boleh mengubah" on public.site_data
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tempat foto
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do update set public = true;

-- Unggah dengan "upsert" (ganti bila sudah ada) butuh izin lihat + tambah + ubah
drop policy if exists "admin lihat foto" on storage.objects;
create policy "admin lihat foto" on storage.objects
  for select to authenticated using (bucket_id = 'media' and public.is_admin());

drop policy if exists "admin unggah foto" on storage.objects;
create policy "admin unggah foto" on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "admin ubah foto" on storage.objects;
create policy "admin ubah foto" on storage.objects
  for update to authenticated using (bucket_id = 'media' and public.is_admin());

drop policy if exists "admin hapus foto" on storage.objects;
create policy "admin hapus foto" on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_admin());
