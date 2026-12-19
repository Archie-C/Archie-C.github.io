-- Apply after setup.sql. Each row leases both colours of one pairing.
begin;
insert into public.model_exercises
(id,primary_metric,higher_is_better,secondary_metrics,model_max_bytes,weights_max_bytes,concurrent_limit)
values ('twin-gates','elo',true,array['wins','draws','losses'],131072,20971520,2)
on conflict(id) do nothing;

create table if not exists public.gate_pairs (
 id uuid primary key default gen_random_uuid(),
 a uuid not null references public.model_submissions,
 b uuid references public.model_submissions,
 bot text check(bot in ('Random','Greedy')),
 created_at timestamptz not null default now(),
 token uuid, expires timestamptz, attempts int not null default 0,
 games jsonb, finished timestamptz,
 check ((bot is null) <> (b is null) and a is distinct from b)
);
alter table public.gate_pairs add column if not exists qualifier boolean not null default false;
alter table public.gate_pairs add column if not exists passed boolean;
create table if not exists public.gate_rounds (
 slot timestamptz primary key,
 bye uuid references public.model_participants
);
alter table public.gate_rounds enable row level security;
revoke all on public.gate_rounds from public,anon,authenticated;
-- Start at the next UTC boundary. Reapplying this migration preserves the clock.
insert into gate_rounds(slot)
 select date_bin('4 hours',now(),timestamptz '2000-01-01 00:00+00')
 where not exists(select from gate_rounds) on conflict do nothing;
alter table public.gate_pairs add column if not exists round_slot timestamptz references public.gate_rounds(slot);
-- Qualifiers are directional. A former incumbent can challenge its successor.
drop index if exists public.gate_peers;
create unique index gate_peers on public.gate_pairs(least(a,b),greatest(a,b)) where b is not null and not qualifier and round_slot is null;
create index if not exists gate_recent on public.gate_pairs(least(a,b),greatest(a,b),created_at desc) where not qualifier;
create index if not exists gate_unfinished on public.gate_pairs(created_at) where finished is null;
create unique index if not exists gate_tests on public.gate_pairs(a,b) where qualifier and passed is not true;
create unique index if not exists gate_bots on public.gate_pairs(a,bot) where b is null;
alter table public.gate_pairs enable row level security;
revoke all on public.gate_pairs from public, anon, authenticated;

-- Remember the previous published player even after unpublishing.
create table if not exists public.gate_entries (
 participant uuid primary key references public.model_participants,
 incumbent uuid not null references public.model_submissions,
 pending uuid references public.gate_pairs
);
alter table public.gate_entries enable row level security;
revoke all on public.gate_entries from public,anon,authenticated;
insert into gate_entries(participant,incumbent)
 select participant_id,submission_id from model_leaderboard where exercise_id='twin-gates'
 on conflict do nothing;
-- Recover hidden entries from the pre-qualifier deployment.
insert into gate_entries(participant,incumbent)
 select distinct on (s.participant_id) s.participant_id,p.a
 from gate_pairs p join model_submissions s on s.id=p.a
 where not p.qualifier and p.round_slot is null order by s.participant_id,p.created_at desc
 on conflict do nothing;

create or replace view public.gate_ready as
 select p.id from gate_pairs p where p.finished is null and
 not exists(select from model_submissions s where s.id in (p.a,p.b) and not model_has_name(s.participant_id)) and
 case when p.qualifier then exists(select from gate_entries e where e.pending=p.id and e.incumbent=p.b)
 else exists(select from model_leaderboard where submission_id=p.a)
 and (p.b is null or exists(select from model_leaderboard where submission_id=p.b)) end;
revoke all on public.gate_ready from public,anon,authenticated;

create or replace function public.gate_schedule() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare current_id uuid; challenge gate_pairs; opponents int:=10;
begin
 if tg_op='DELETE' then
  if old.exercise_id='twin-gates' then
   update gate_entries set pending=null where participant=old.participant_id;
  end if;
  return old;
 end if;
 if new.exercise_id <> 'twin-gates' then return new; end if;
 perform pg_advisory_xact_lock(621006);
 -- Allow a qualifier requested before the cutoff to complete its promotion.
 if exists(select from model_exercises where id='twin-gates' and deadline<=now())
 and not exists(select from gate_entries e join gate_pairs p on p.id=e.pending
                where e.participant=new.participant_id and p.a=new.submission_id and p.passed)
 then raise exception 'Submissions are closed'; end if;
 insert into gate_entries(participant,incumbent) values(new.participant_id,new.submission_id)
 on conflict do nothing;
 select incumbent into current_id from gate_entries where participant=new.participant_id for update;
 if current_id<>new.submission_id then
  insert into gate_pairs(a,b,qualifier) values(new.submission_id,current_id,true) on conflict do nothing;
  select * into challenge from gate_pairs where qualifier and passed is not true and a=new.submission_id and b=current_id;
  if challenge.finished is null then
   update gate_entries set pending=challenge.id where participant=new.participant_id;
  end if;
  -- Suppress the leaderboard upsert until the worker reports a win.
  return null;
 end if;
 if exists(select from gate_pairs where a=new.submission_id and not qualifier and round_slot is null) then return new; end if;
 if exists(select from gate_pairs where a=new.submission_id and passed) then opponents:=9; end if;
 insert into gate_pairs(a,b,bot)
 select new.submission_id,opponent,bot from (
   select s.id opponent,null::text bot,abs((s.result->>'elo')::numeric-1200) distance
   from model_leaderboard l join model_submissions s on s.id=l.submission_id
   where l.exercise_id='twin-gates' and l.participant_id<>new.participant_id and model_has_name(l.participant_id)
   union all select null,'Greedy',10000
   union all select null,'Random',10001
 ) pool order by distance,random() limit opponents on conflict do nothing;
 return new;
end $$;
drop trigger if exists gate_publication on public.model_leaderboard;
create trigger gate_publication before insert or delete on public.model_leaderboard
 for each row execute function public.gate_schedule();

-- Called only by the trusted claim path. One transaction reserves and builds
-- the latest due round. Downtime does not create a backlog of missed rounds.
create or replace function public.gate_tick(p_now timestamptz) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare
 epoch_utc constant timestamptz := '2000-01-01 00:00+00';
 due timestamptz := date_bin('4 hours',p_now,epoch_utc);
 last_slot timestamptz;
 pool uuid[]; player uuid; opponent uuid; sitting uuid; rating numeric;
begin
 select date_bin('4 hours',deadline,epoch_utc)+interval '4 hours' into last_slot
 from model_exercises where id='twin-gates';
 due:=least(due,last_slot);
 if exists(select from gate_rounds where slot>=due) then return; end if;
 perform pg_advisory_xact_lock(621006);
 if exists(select from gate_rounds where slot>=due) then return; end if;
 -- Let the final roster settle before drawing the last round.
 if due=last_slot and exists(
  select from gate_entries e join gate_pairs p on p.id=e.pending
  where p.finished is null and model_has_name(e.participant) and (p.attempts<3 or p.expires>p_now)
 ) then return; end if;
 select array_agg(submission_id order by random()) into pool
 from model_leaderboard where exercise_id='twin-gates' and model_has_name(participant_id);
 if cardinality(pool)%2=1 then
  select l.submission_id into sitting from model_leaderboard l
  where l.submission_id=any(pool)
  order by (select max(slot) from gate_rounds where bye=l.participant_id) nulls first,random()
  limit 1;
  pool:=array_remove(pool,sitting);
 end if;
 insert into gate_rounds(slot,bye) values(due,(select participant_id from model_submissions where id=sitting));
 while cardinality(pool)>=2 loop
  player:=pool[1];
  pool:=array_remove(pool,player);
  if random()<0.15 then
   opponent:=pool[1+floor(random()*cardinality(pool))::int];
  else
   select (result->>'elo')::numeric into rating from model_submissions where id=player;
   -- Among the five nearest, give recent opponents a smaller chance.
   with nearest as (
    select id from model_submissions where id=any(pool)
    order by abs((result->>'elo')::numeric-rating),random() limit 5
   )
   select n.id into opponent from nearest n
   order by random() * case when exists(
    select from gate_pairs p where not p.qualifier and p.created_at>p_now-interval '12 hours'
     and least(p.a,p.b)=least(player,n.id) and greatest(p.a,p.b)=greatest(player,n.id)
   ) then 0.25 else 1 end desc limit 1;
  end if;
  insert into gate_pairs(a,b,round_slot) values(player,opponent,due);
  pool:=array_remove(pool,opponent);
 end loop;
end $$;
revoke all on function public.gate_tick(timestamptz) from public,anon,authenticated;

create or replace function public.gate_claim() returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare pair gate_pairs;
begin
 perform gate_tick(now());
 select p.* into pair from gate_pairs p join gate_ready r on r.id=p.id
 where attempts<3 and (expires is null or expires<now())
 order by qualifier desc,created_at,p.id for update of p skip locked limit 1;
 if not found then return null; end if;
 update gate_pairs set token=gen_random_uuid(),expires=now()+interval '15 minutes', attempts=attempts+1
 where id=pair.id returning * into pair;
 return jsonb_build_object('id',pair.id,'claim_token',pair.token,'a',pair.a,'b',pair.b,'bot',pair.bot,
  'recent_openings',coalesce((select jsonb_agg(opening) from (
   select jsonb_path_query_array(games,'$[0].moves[0 to 3]') opening from gate_pairs
   where not qualifier and finished is not null and pair.b is not null
   and least(a,b)=least(pair.a,pair.b) and greatest(a,b)=greatest(pair.a,pair.b)
   order by created_at desc limit 32
  ) recent),'[]'::jsonb));
end $$;

create or replace function public.gate_artifact(p_pair uuid,p_token uuid,p_submission uuid,p_file text)
returns text language sql stable security definer set search_path=public,pg_temp as $$
 select case p_file when 'model.py' then s.model_path when 'weights.safetensors' then s.weights_path end
 from gate_pairs p join model_submissions s on s.id in (p.a,p.b)
 where p.id=p_pair and p.token=p_token and p.expires>now() and p.finished is null
 and s.id=p_submission and s.exercise_id='twin-gates' and s.status='completed'
$$;

create or replace function public.gate_finish(p_pair uuid,p_token uuid,p_games jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare pair gate_pairs; ra numeric; rb numeric; change numeric; score numeric; i int; g jsonb; points numeric:=0; owner_id uuid;
begin
 select * into pair from gate_pairs where id=p_pair and token=p_token and expires>now()
 and finished is null for update;
 if not found then return false; end if;
 if jsonb_array_length(p_games) is distinct from 2 then raise exception 'Expected two games'; end if;
 if pair.qualifier then
  perform pg_advisory_xact_lock(621006);
  select participant_id into owner_id from model_submissions where id=pair.a;
  perform submission_id from model_leaderboard where participant_id=owner_id and exercise_id='twin-gates' for update;
  perform participant from gate_entries where participant=owner_id and pending=pair.id and incumbent=pair.b for update;
  if not found then return false; end if;
 end if;
 perform id from model_submissions where id in (pair.a,pair.b) order by id for update;
 select (result->>'elo')::numeric into ra from model_submissions where id=pair.a;
 select (result->>'elo')::numeric into rb from model_submissions where id=pair.b;
 rb:=coalesce(rb,case pair.bot when 'Random' then 900 else 1200 end);
 for i in 0..1 loop
  g:=p_games->i;
  if not (g ? 'winner') or g->'winner' not in ('0'::jsonb,'1'::jsonb,'null'::jsonb)
   or jsonb_typeof(g->'moves') is distinct from 'array' or jsonb_array_length(g->'moves')>80
   or coalesce(g->>'reason','') not in ('gate','mate','limit','stalemate','repetition','forfeit')
   then raise exception 'Invalid game'; end if;
  score:=case when g->>'winner' is null then 0.5 when (g->>'winner')::int=i then 1 else 0 end;
  if pair.qualifier then
   points:=points+score;
   continue;
  end if;
  change:=round(32*(score-1/(1+power(10::numeric,(rb-ra)/400))),4);
  ra:=ra+change;
  if pair.b is not null then rb:=rb-change; end if;
  update model_submissions set result=result||jsonb_build_object(
   'elo',case when id=pair.a then ra else rb end,
   'wins',(result->>'wins')::int+((id=pair.a and score=1) or (id<>pair.a and score=0))::int,
   'draws',(result->>'draws')::int+(score=0.5)::int,
   'losses',(result->>'losses')::int+((id=pair.a and score=0) or (id<>pair.a and score=1))::int)
   where id in (pair.a,pair.b);
 end loop;
 update gate_pairs set games=p_games,finished=now(),token=null,expires=null,
  passed=case when pair.qualifier then points>1 end where id=p_pair;
 if pair.qualifier then
  update gate_entries set incumbent=case when points>1 then pair.a else pair.b end
   where participant=owner_id;
  if points>1 then perform model_publish(owner_id,'twin-gates',pair.a); end if;
  update gate_entries set pending=null where participant=owner_id;
 end if;
 return true;
end $$;

create or replace function public.gate_dashboard(p_participant uuid,p_exercise text) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 with mine as (
  select p.*,case when qualifier then 'Challenger' else pa.display_name end player,
  case when qualifier then 'Incumbent' else coalesce(pb.display_name,p.bot) end opponent
  from gate_pairs p join model_submissions a on a.id=p.a join model_participants pa on pa.id=a.participant_id
  left join model_submissions b on b.id=p.b left join model_participants pb on pb.id=b.participant_id
  where p_participant in (a.participant_id,b.participant_id)
 )
 select model_dashboard(p_participant,p_exercise)||jsonb_build_object(
 'name',case when model_has_name(p_participant) then (select display_name from model_participants where id=p_participant) end,
 'closed',exists(select from model_exercises where id='twin-gates' and deadline<=now()),
 'incumbent',(select incumbent from gate_entries where participant=p_participant),
 'qualifiers',coalesce((select jsonb_object_agg(m.a::text,
  case when m.passed=false then 'failed' when m.attempts>=3 and m.expires<=now() then 'expired' else 'pending' end)
  from mine m join gate_entries e on e.participant=p_participant and e.incumbent=m.b
  where m.qualifier and (m.passed=false or m.id=e.pending)),'{}'::jsonb),
 'pending',exists(select from mine m join gate_ready r using(id) where attempts<3 or expires>now()),
 'arena',coalesce((select jsonb_agg(g||jsonb_build_object('key',id::text||'-'||n,'qualifier',qualifier,'passed',passed,'round',round_slot,
 'white',case n when 1 then player else opponent end,'black',case n when 1 then opponent else player end)
 order by finished desc,n) from mine cross join lateral jsonb_array_elements(games) with ordinality as game(g,n)),'[]'::jsonb))
$$;
revoke all on function public.gate_schedule(),public.gate_claim(),public.gate_artifact(uuid,uuid,uuid,text),
 public.gate_finish(uuid,uuid,jsonb),public.gate_dashboard(uuid,text) from public,anon,authenticated;
grant execute on function public.gate_claim(),public.gate_artifact(uuid,uuid,uuid,text),
 public.gate_finish(uuid,uuid,jsonb),public.gate_dashboard(uuid,text) to service_role;
commit;
