-- قاعدة بيانات «نطاقات النظافة» على Supabase
-- التنفيذ: لوحة Supabase > SQL Editor > الصق هذا الملف > Run (آمن للتكرار)
-- كل جدول: id (نص) + data (JSON) + updated_at، فإضافة حقول جديدة في js/schema.js لا تتطلب أي تعديل هنا.
-- الهندسة (GeoJSON) تُحفظ داخل data.geometry. للتحليل المكاني المتقدم يمكن لاحقًا إضافة أعمدة PostGIS.

create table if not exists public.nc_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.nc_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.nc_admins where user_id = auth.uid());
$$;

alter table public.nc_admins enable row level security;
drop policy if exists "admin reads own row" on public.nc_admins;
create policy "admin reads own row" on public.nc_admins
  for select to authenticated using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['nc_zones', 'nc_contracts', 'nc_neighborhoods', 'nc_roads', 'nc_stations', 'nc_shifts', 'nc_overtime'] loop
    execute format('create table if not exists public.%I (
      id text primary key,
      data jsonb not null default ''{}''::jsonb,
      updated_at timestamptz not null default now()
    )', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select using (true)', t);
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('create policy "admin write" on public.%I for all to authenticated using (public.nc_is_admin()) with check (public.nc_is_admin())', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

grant select on public.nc_admins to authenticated;

-- جدول الشفتات (nc_shifts): القراءة للجميع والتعديل/الإضافة/الحذف للمدراء فقط (السياسات أعلاه).
-- data = { name, start "HH:MM", end "HH:MM", order }. النهاية قبل البداية = الشفت يعبر منتصف الليل.
-- الزرع الأولي يحدث فقط إذا كان الجدول فارغًا، فإعادة تنفيذ الملف لا تُرجع شفتات حذفها المدير.
insert into public.nc_shifts (id, data)
select v.id, v.data::jsonb
from (values
  ('shift-a', '{"name":"Shift A","start":"05:00","end":"13:00","order":1}'),
  ('shift-b', '{"name":"Shift B","start":"14:00","end":"21:00","order":2}'),
  ('shift-c', '{"name":"Shift C","start":"22:00","end":"06:00","order":3}')
) as v(id, data)
where not exists (select 1 from public.nc_shifts);

-- جدول الساعات الإضافية (nc_overtime): أيام الجمعة والسبت فقط، بنفس الشفتات والأوقات ونفس سياسات الصلاحيات.
insert into public.nc_overtime (id, data)
select v.id, v.data::jsonb
from (values
  ('ot-a', '{"name":"Shift A","start":"05:00","end":"13:00","order":1}'),
  ('ot-b', '{"name":"Shift B","start":"14:00","end":"21:00","order":2}'),
  ('ot-c', '{"name":"Shift C","start":"22:00","end":"06:00","order":3}')
) as v(id, data)
where not exists (select 1 from public.nc_overtime);

-- بعد إنشاء مستخدمك من Authentication > Users، اجعله مديرًا (غيّر البريد):
-- insert into public.nc_admins (user_id) select id from auth.users where email = 'you@example.com';
