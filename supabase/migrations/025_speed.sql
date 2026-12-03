-- 025: Speed. The rules that decide who may see which rows were checked again for every single
-- row ("is this person an admin?" asked thousands of times per page load). Here the same rules are
-- written so each question is asked once per request, and lookups get the indexes they need.
-- Nothing about who can see what changes. Safe to run twice.

-- Indexes for the lookups the rules and the site make.
create index if not exists idx_group_members_user on group_members(user_id);
create index if not exists idx_routes_created_by on routes(created_by);
create index if not exists idx_routes_group on routes(group_id);
create index if not exists idx_locations_created_by on locations(created_by);
create index if not exists idx_route_locations_location on route_locations(location_id);
create index if not exists idx_photos_user on photos(user_id);

-- Mivtzoim entries
drop policy if exists "Users view own activity" on mivtzoim_activity;
create policy "Users view own activity" on mivtzoim_activity for select using ((select auth.uid()) = user_id);
drop policy if exists "Admins view all activity" on mivtzoim_activity;
create policy "Admins view all activity" on mivtzoim_activity for select using ((select public.is_admin()));

-- Routes, places and stops
drop policy if exists "View accessible routes" on routes;
create policy "View accessible routes" on routes for select
using (created_by = (select auth.uid()) or (group_id is not null and public.is_group_member(group_id)));
drop policy if exists "Admins view all routes" on routes;
create policy "Admins view all routes" on routes for select using ((select public.is_admin()));
drop policy if exists "Admins view all locations" on locations;
create policy "Admins view all locations" on locations for select using ((select public.is_admin()));
drop policy if exists "View reachable locations" on locations;
create policy "View reachable locations" on locations for select
using (created_by = (select auth.uid()) or exists (
  select 1 from route_locations rl where rl.location_id = locations.id and public.can_access_route(rl.route_id)));
drop policy if exists "Admins view all route stops" on route_locations;
create policy "Admins view all route stops" on route_locations for select using ((select public.is_admin()));

-- People
drop policy if exists "Users can view own profile" on profiles;
create policy "Users can view own profile" on profiles for select using ((select auth.uid()) = id);
drop policy if exists "Admins view all profiles" on profiles;
create policy "Admins view all profiles" on profiles for select using ((select public.is_admin()));

-- Mivtzoim lists
drop policy if exists "Admins view all categories" on personal_categories;
create policy "Admins view all categories" on personal_categories for select using ((select public.is_admin()));
drop policy if exists "Everyone signed in sees shared categories" on personal_categories;
create policy "Everyone signed in sees shared categories" on personal_categories for select using (shared and (select auth.uid()) is not null);
drop policy if exists "Users manage own personal categories" on personal_categories;
create policy "Users manage own personal categories" on personal_categories for all
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Groups
drop policy if exists "Admins view all memberships" on group_members;
create policy "Admins view all memberships" on group_members for select using ((select public.is_admin()));
drop policy if exists "Admins view all groups" on groups;
create policy "Admins view all groups" on groups for select using ((select public.is_admin()));

-- The database works out its best way to answer with the new indexes.
analyze mivtzoim_activity;
analyze routes;
analyze locations;
analyze route_locations;
analyze profiles;
