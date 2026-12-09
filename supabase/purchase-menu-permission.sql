-- MAMBO KASIR: izin khusus menu Pembelian & Utang untuk akun kasir.
-- Additive migration; tidak mengubah stok, transaksi, akun, atau data pembelian yang sudah ada.
create table if not exists public.mambo_staff_permissions (
 store_id uuid not null references public.mambo_stores(id) on delete cascade,
 staff_id uuid not null references public.mambo_staff_accounts(id) on delete cascade,
 permission_key text not null check (permission_key in ('purchasing')),
 enabled boolean not null default false,
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key(store_id,staff_id,permission_key)
);
alter table public.mambo_staff_permissions enable row level security;
revoke all on public.mambo_staff_permissions from public,anon,authenticated;

create or replace function public.mambo_owner_purchase_access_list(p_store_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v jsonb;
begin
 if auth.uid() is null or not public.mambo_is_owner(p_store_id) then raise exception 'Akses hanya untuk Owner toko.'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'staff_id',a.id,'username',a.username,'display_name',a.display_name,
  'job_title',r.title,'active',a.active,
  'enabled',coalesce(p.enabled,false)
 ) order by a.display_name),'[]'::jsonb)
 into v
 from public.mambo_staff_accounts a
 left join public.mambo_staff_roles r on r.id=a.staff_role_id and r.store_id=a.store_id
 left join public.mambo_staff_permissions p on p.staff_id=a.id and p.store_id=a.store_id and p.permission_key='purchasing'
 where a.store_id=p_store_id and r.permission_role='cashier';
 return v;
end $$;

create or replace function public.mambo_owner_purchase_access_set(p_store_id uuid,p_staff_id uuid,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_role text;
begin
 if auth.uid() is null or not public.mambo_is_owner(p_store_id) then raise exception 'Akses hanya untuk Owner toko.'; end if;
 select r.permission_role into v_role
 from public.mambo_staff_accounts a
 join public.mambo_staff_roles r on r.id=a.staff_role_id and r.store_id=a.store_id
 where a.id=p_staff_id and a.store_id=p_store_id and a.active=true and r.active=true;
 if v_role is distinct from 'cashier' then raise exception 'Izin ini hanya dapat diberikan kepada akun Kasir aktif.'; end if;
 insert into public.mambo_staff_permissions(store_id,staff_id,permission_key,enabled,updated_at,updated_by)
 values(p_store_id,p_staff_id,'purchasing',coalesce(p_enabled,false),now(),auth.uid())
 on conflict(store_id,staff_id,permission_key) do update
 set enabled=excluded.enabled,updated_at=now(),updated_by=auth.uid();
 return jsonb_build_object('ok',true,'enabled',coalesce(p_enabled,false));
end $$;

create or replace function public.mambo_device_purchase_access(p_device_token text,p_staff_session_token text)
returns boolean language plpgsql security definer set search_path=public
as $$
declare v_store uuid; v_staff uuid; v_role text; v_enabled boolean;
begin
 select d.store_id,a.id,r.permission_role into v_store,v_staff,v_role
 from public.mambo_device_staff_sessions s
 join public.mambo_cashier_devices d on d.id=s.device_id
 join public.mambo_staff_accounts a on a.id=s.staff_id
 join public.mambo_staff_roles r on r.id=a.staff_role_id and r.store_id=a.store_id
 where s.token_hash=encode(digest(coalesce(p_staff_session_token,''),'sha256'),'hex')
 and d.token_hash=encode(digest(coalesce(p_device_token,''),'sha256'),'hex')
 and d.revoked_at is null and s.revoked_at is null and s.expires_at>now()
 and a.active=true and r.active=true;
 if v_staff is null then raise exception 'Sesi karyawan tidak berlaku. Silakan login ulang.'; end if;
 if v_role<>'cashier' then return false; end if;
 select enabled into v_enabled from public.mambo_staff_permissions
 where store_id=v_store and staff_id=v_staff and permission_key='purchasing';
 return coalesce(v_enabled,false);
end $$;

revoke all on function public.mambo_owner_purchase_access_list(uuid) from public;
revoke all on function public.mambo_owner_purchase_access_set(uuid,uuid,boolean) from public;
revoke all on function public.mambo_device_purchase_access(text,text) from public;
grant execute on function public.mambo_owner_purchase_access_list(uuid) to authenticated;
grant execute on function public.mambo_owner_purchase_access_set(uuid,uuid,boolean) to authenticated;
grant execute on function public.mambo_device_purchase_access(text,text) to anon,authenticated;
notify pgrst,'reload schema';
