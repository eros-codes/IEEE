-- Data the browser scenarios start from, on top of seed + demo + the people made through the API
-- (support/fixtures.ts). Runs once per test run on a fresh database.

-- membership requests waiting for review: the six students with a complete profile, oldest first
insert into memberships(user_id, status, applicant_note, interests, terms_accepted_at, created_at)
select u.id, 'pending',
       case when u.phone = '09355071903' then 'می‌خوام توی کمیتهٔ فنی و برگزاری کارگاه‌ها فعالیت کنم.' end,
       case when u.phone = '09355071903' then 'رباتیک,الکترونیک,برگزاری رویداد' end,
       now(), now() - ((6 - x.n) || ' days')::interval
from (values ('09355071903', 0), ('09352406547', 1), ('09356035421', 2), ('09357191502', 3), ('09352182430', 4), ('09352497525', 5)) x(phone, n)
join users u on u.phone = x.phone;

-- the instructor (09351112255, speaker «مهندس سارا محمدی»): also listed on the ESP32 course, without edit rights
insert into course_instructors (course_id, speaker_id, can_edit, revenue_share_percent)
select c.id, s.id, false, 25 from courses c, speakers s join users u on u.id = s.user_id
where c.slug = 'esp32-iot' and u.phone = '09351112255'
  and not exists (select 1 from course_instructors ci where ci.course_id = c.id and ci.speaker_id = s.id);

-- instructor panel: seven sales of the Python course (2 pending, 1 reversed, 2 available, 2 paid out) and one payout
do $$
declare sp bigint; co bigint; u bigint; p bigint; e bigint; i int := 0; st text; po bigint;
begin
  select s.id into sp from speakers s join users x on x.id = s.user_id where x.phone = '09351112255';
  select id into co from courses where slug = 'python-for-electrical-engineers';
  insert into instructor_payouts(speaker_id, amount, status, bank_reference, paid_at, created_by, period_from, period_to)
    values (sp, 7120000, 'paid', '1405070198765', now() - interval '40 days', (select id from users where phone = '09120000000'), current_date - 200, current_date - 45) returning id into po;
  for u in select id from users where phone in ('09351112266', '09355071903', '09352406547', '09356035421', '09357191502', '09352182430', '09352497525') order by id loop
    i := i + 1;
    insert into payments(user_id, amount, purpose, gateway, status, ref_id, paid_at, created_at) values (u, 8900000, 'course', 'mock', 'paid', 'TEACHDEMO' || i, now() - (i * 25 || ' days')::interval, now() - (i * 25 || ' days')::interval) returning id into p;
    insert into enrollments(course_id, user_id, status, amount, payment_id, enrolled_at) values (co, u, 'active', 8900000, p, now() - (i * 25 || ' days')::interval) returning id into e;
    st := case when i <= 2 then 'pending' when i = 3 then 'reversed' when i <= 5 then 'available' else 'paid' end;
    insert into instructor_earnings(speaker_id, course_id, enrollment_id, payment_id, sale_amount, share_percent, amount, status, payout_id, available_at, created_at)
      values (sp, co, e, p, 8900000, 40, case when st = 'reversed' then 0 else 3560000 end, st, case when st = 'paid' then po end,
              case when st = 'pending' then now() + interval '6 days' else now() - (i * 25 - 14 || ' days')::interval end, now() - (i * 25 || ' days')::interval);
  end loop;
end $$;

-- a team competition open for registration (copy of RoboTabriz) with every question type, and a 20% code
insert into events (slug,event_type,title_fa,title_en,summary_fa,summary_en,level,outcomes_fa,outcomes_en,description_fa,description_en,cover_url,venue_fa,venue_en,is_online,online_link,starts_at,ends_at,registration_opens_at,registration_closes_at,submissions_close_at,capacity,has_waitlist,price,member_price,is_team_based,min_team_size,max_team_size,has_certificate,certificate_min_attendance,is_featured,status,created_by,created_at,updated_at)
select 'team-test',event_type,'مسابقهٔ آزمایشی تیمی',title_en,summary_fa,summary_en,level,outcomes_fa,outcomes_en,description_fa,description_en,cover_url,venue_fa,venue_en,is_online,online_link,now()+interval '5 days',now()+interval '6 days',now()-interval '1 day',now()+interval '4 days',null,capacity,has_waitlist,price,member_price,is_team_based,min_team_size,max_team_size,has_certificate,certificate_min_attendance,false,status,created_by,now(),now() from events where slug='robotabriz-1405';
insert into event_form_fields (event_id,label_fa,label_en,field_type,options,is_required,sort_order)
select (select id from events where slug='team-test'),label_fa,label_en,field_type,options,is_required,sort_order from event_form_fields where event_id=(select id from events where slug='robotabriz-1405');
insert into event_form_fields (event_id,label_fa,label_en,field_type,options,is_required,sort_order) values ((select id from events where slug='team-test'),'کارت دانشجویی','Student card','file',null,false,10),((select id from events where slug='team-test'),'قوانین مسابقه رو می‌پذیرم','I accept the competition rules','checkbox',null,true,11),((select id from events where slug='team-test'),'زمینه‌های علاقه','Areas of interest','multiselect','["کنترل","بینایی ماشین","مکانیک"]',false,12);
insert into discount_codes (code,percent_off,applies_to,members_only,is_active,used_count) values ('TEST20',20,'events',false,true,0) on conflict (code) do nothing;
insert into discount_codes (code,percent_off,applies_to,members_only,is_active,used_count) values ('CRS30',30,'courses',false,true,0) on conflict (code) do nothing;

-- elections and members
-- members: 07 approved (votes), 05 signed up (education, no identity number or residence yet) and no membership (applies)
insert into user_education (user_id, student_status, faculty_id, major_id, degree_level, student_id, entry_year)
select u.id, 'tabriz', fm.faculty_id, fm.major_id, 'bachelor', '4021234' || right(u.phone, 1), 1402
from users u, (select faculty_id, major_id from faculty_majors order by id limit 1) fm
where u.phone in ('09900000005','09900000007') and not exists (select 1 from user_education e where e.user_id = u.id);
update users set profile_completed_at = coalesce(profile_completed_at, now()) where phone in ('09900000005','09900000007');
delete from memberships where user_id in (select id from users where phone in ('09900000005','09900000007'));
insert into memberships(user_id, status, terms_accepted_at, reviewed_at) select id, 'approved', now(), now() from users where phone='09900000007';
-- the open election starts clean
delete from election_votes where election_id=(select id from elections where slug='council-6');
delete from election_voters where election_id=(select id from elections where slug='council-6');
update elections set voting_starts_at = now() - interval '1 day', voting_ends_at = now() + interval '3 days', candidacy_opens_at = now() - interval '20 days', candidacy_closes_at = now() - interval '6 days' where slug='council-6';
-- a finished election with published results
delete from election_votes where election_id in (select id from elections where slug='council-5');
delete from election_voters where election_id in (select id from elections where slug='council-5');
delete from election_candidates where election_id in (select id from elections where slug='council-5');
delete from elections where slug='council-5';
insert into elections(slug, title_fa, title_en, term_number, seats, max_choices, members_only, voting_starts_at, voting_ends_at, results_published_at, status, description_fa, description_en)
 values ('council-5','انتخابات شورای مرکزی دورهٔ پنجم','Central council election — term 5',5,2,2,true, now()-interval '370 days', now()-interval '367 days', now()-interval '366 days','published','دورهٔ قبل','The previous term');
insert into election_candidates(election_id, full_name_fa, full_name_en, status, is_elected, sort_order)
 select e.id, x.n, x.en, 'approved', x.el, x.o from elections e, (values ('علی رضایی','Ali Rezaei',true,0),('مریم نوری','Maryam Nouri',true,1),('رضا احمدی','Reza Ahmadi',false,2)) x(n,en,el,o) where e.slug='council-5';
insert into election_votes(election_id, candidate_id) select c.election_id, c.id from election_candidates c, generate_series(1, 5) g where c.full_name_fa='علی رضایی' and c.election_id=(select id from elections where slug='council-5');
insert into election_votes(election_id, candidate_id) select c.election_id, c.id from election_candidates c, generate_series(1, 3) g where c.full_name_fa='مریم نوری' and c.election_id=(select id from elections where slug='council-5');
insert into election_votes(election_id, candidate_id) select c.election_id, c.id from election_candidates c, generate_series(1, 1) g where c.full_name_fa='رضا احمدی' and c.election_id=(select id from elections where slug='council-5');
insert into election_voters(election_id, user_id) select e.id, u.id from elections e, users u where e.slug='council-5' and u.phone in ('09900000001','09900000002','09900000003','09900000004','09900000008');
