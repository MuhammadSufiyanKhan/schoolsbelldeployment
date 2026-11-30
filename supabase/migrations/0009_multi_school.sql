-- Multi-school support for the developer panel. Every function here is callable ONLY by the service role.
-- (Tenant isolation itself is unchanged: every table carries school_id and row level security scopes it to the signed-in person's school.)

create function public.dev_create_school(p_name text, p_slug text, p_campus text) returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid; cid uuid;
begin
  if p_slug !~ '^[a-z0-9-]{3,30}$' then raise exception 'The school code must be 3 to 30 characters: lower-case letters, digits and hyphens'; end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_campus), '') = '' then raise exception 'Give the school and the first campus a name'; end if;
  insert into public.schools(name, slug) values (trim(p_name), p_slug) returning id into sid;
  insert into public.campuses(school_id, name) values (sid, trim(p_campus)) returning id into cid;
  perform app.seed_permissions(sid);      -- the default permissions for every role
  return jsonb_build_object('school_id', sid, 'campus_id', cid);
end $$;

create function public.dev_seed_demo(sch uuid, camp uuid) returns void language plpgsql security definer set search_path = public as $$
declare
  c int; s int; t int; n int; d int; p int;
  cls uuid[] := '{}'; cid uuid; sid uuid;
  tnames text[] := array['Mr. Imran Qureshi','Ms. Saima Rashid','Mr. Kamran Yousaf','Ms. Nadia Hameed','Mr. Adeel Sheikh','Ms. Rubina Anwar','Mr. Tariq Mehmood','Ms. Farah Naeem'];
  tdesig text[] := array['Senior Teacher','Teacher','Teacher','Senior Teacher','Teacher','Teacher','Teacher','Teacher'];
  tstaff uuid[] := '{}';
  subj text[] := array['Maths','English','Urdu','Science','Islamiat','Social Studies'];
  boys text[] := array['Ahmed Raza','Bilal Hussain','Hamza Ali','Usman Tariq','Zain Abbas','Ibrahim Shah','Faisal Mehmood','Daniyal Khan','Saad Iqbal','Talha Aslam','Hassan Javed','Umar Farooq','Ali Haider','Rayyan Malik','Moiz Siddiqui'];
  girls text[] := array['Ayesha Noor','Fatima Zahra','Hira Aslam','Maryam Khan','Zainab Fatima','Sana Malik','Iqra Bashir','Laiba Ahmed','Noor ul Ain','Areeba Tariq','Hoor Fatima','Mahnoor Ali','Eman Shah','Alina Raza','Kainat Butt'];
  fathers text[] := array['Muhammad Aslam','Abdul Rehman','Tariq Mehmood','Shahid Iqbal','Naveed Akhtar','Rashid Ali','Zafar Iqbal','Khalid Hussain','Imtiaz Ahmed','Javed Akhtar'];
  nm text; g text; stid uuid; fee numeric; ch uuid; m int; mon text; amt numeric; r int; ex uuid; tot numeric; ab numeric; pct numeric;
  exam_names text[] := array['Mid-Term 2026','Class Test 1'];
begin
  -- staff: 8 teachers + accountant + clerk
  for t in 1..8 loop
    insert into public.staff(school_id,campus_id,emp_no,full_name,designation,department,phone,salary,join_date)
    values (sch,camp,'DEMO-T'||t,tnames[t],tdesig[t],'Academics','0300-55'||lpad((1000+t*37)::text,5,'1'),45000+t*2500,date '2021-04-01'+t*60) returning id into sid;
    tstaff := tstaff || sid;
  end loop;
  insert into public.staff(school_id,campus_id,emp_no,full_name,designation,department,phone,salary,join_date) values
    (sch,camp,'DEMO-A1','Mr. Sohail Butt','Accountant','Office','0321-5550101',55000,date '2020-08-01'),
    (sch,camp,'DEMO-A2','Ms. Rabia Khalid','Office Clerk','Office','0322-5550102',38000,date '2022-01-10');
  -- classes: reuse Class 1-A if it exists, add Class 2..6
  select id into cid from public.classes where school_id = sch and name='Class 1' and section='A' limit 1;
  if cid is null then insert into public.classes(school_id,campus_id,name,section) values (sch,camp,'Class 1','A') returning id into cid; end if;
  cls := cls || cid;
  for c in 2..6 loop
    insert into public.classes(school_id,campus_id,name,section) values (sch,camp,'Class '||c,'A') returning id into cid; cls := cls || cid;
  end loop;
  for c in 1..6 loop
    update public.classes set monthly_fee = 2000 + c*500, class_teacher = tstaff[c] where id = cls[c];
    for s in 1..6 loop
      if exists (select 1 from public.subjects where class_id=cls[c] and name=subj[s]) then
        update public.subjects set teacher_id = tstaff[((s-1)+(c-1))%8+1] where class_id=cls[c] and name=subj[s];
      else
        insert into public.subjects(school_id,campus_id,class_id,name,teacher_id) values (sch,camp,cls[c],subj[s],tstaff[((s-1)+(c-1))%8+1]);
      end if;
    end loop;
    -- students
    for n in 1..10 loop
      if n % 2 = 1 then g:='M'; nm := boys[((c*3+n) % 15)+1]; else g:='F'; nm := girls[((c*5+n) % 15)+1]; end if;
      insert into public.students(school_id,campus_id,class_id,admission_no,roll_no,full_name,gender,dob,guardian_name,guardian_phone,address)
      values (sch,camp,cls[c],'DEMO-'||c||'-'||lpad(n::text,2,'0'),n::text,nm,g,date '2019-03-10' - (c*365) + (n*23),
        fathers[((c+n)%10)+1],'0300-'||lpad((1234000+c*100+n)::text,7,'0'),'House '||(n*3+c)||', Street '||c||', Lahore');
    end loop;
  end loop;
  -- timetable: Mon-Fri, 6 periods; teacher of subject s in class c is (s+c)%8, so no teacher is ever double-booked
  for c in 1..6 loop for d in 0..4 loop for p in 1..6 loop
    insert into public.timetable(school_id,campus_id,class_id,day,period,subject_id)
    select sch,camp,cls[c],d,p,id from public.subjects where class_id=cls[c] and name=subj[((p-1+d)%6)+1];
  end loop; end loop; end loop;
  -- student attendance: last 28 days except Sundays; a few children are often absent
  insert into public.attendance(student_id,date,school_id,campus_id,class_id,status,method)
  select st.id, dd::date, sch, camp, st.class_id,
    case when (abs(hashtext(st.id::text||dd::text)) % 100) < (case when st.roll_no='3' then 62 else 88 end) then 'P'
         when (abs(hashtext(st.id::text||dd::text)) % 100) < (case when st.roll_no='3' then 90 else 93 end) then 'A'
         when (abs(hashtext(st.id::text||dd::text)) % 100) < 97 then 'L' else 'LV' end, 'manual'
  from public.students st, generate_series(current_date-28, current_date-1, interval '1 day') dd
  where st.school_id = sch and st.admission_no like 'DEMO-%' and extract(dow from dd) <> 0
  on conflict do nothing;
  -- staff attendance, with one teacher absent today so the cover page has something to arrange
  insert into public.staff_attendance(staff_id,date,school_id,campus_id,status)
  select sf.id, dd::date, sch, camp, case when (abs(hashtext(sf.id::text||dd::text)) % 100) < 92 then 'P' when (abs(hashtext(sf.id::text||dd::text)) % 100) < 97 then 'L' else 'A' end
  from public.staff sf, generate_series(current_date-10, current_date-1, interval '1 day') dd where sf.school_id = sch and sf.emp_no like 'DEMO-%' and extract(dow from dd) <> 0 on conflict do nothing;
  insert into public.staff_attendance(staff_id,date,school_id,campus_id,status) select id,current_date,sch,camp,case when emp_no='DEMO-T3' then 'A' else 'P' end from public.staff where school_id = sch and emp_no like 'DEMO-%' on conflict do nothing;
  -- exams and marks
  for c in 1..6 loop for t in 1..2 loop
    tot := case when t=1 then 100 else 25 end;
    insert into public.exams(school_id,campus_id,class_id,name,exam_date,total,published) values (sch,camp,cls[c],exam_names[t],current_date-(case when t=1 then 21 else 8 end),tot, c<=4) returning id into ex;
    insert into public.marks(exam_id,student_id,subject_id,school_id,campus_id,class_id,obtained,source)
    select ex, st.id, sb.id, sch, camp, cls[c],
      round(tot * least(0.98, greatest(0.28, (0.45 + (abs(hashtext(st.id::text)) % 45)/100.0) + ((abs(hashtext(st.id::text||sb.id::text||ex::text)) % 21) - 10)/100.0)))::numeric, 'manual'
    from public.students st join public.subjects sb on sb.class_id = st.class_id where st.class_id = cls[c] and st.admission_no like 'DEMO-%';
  end loop; end loop;
  -- fees: last 4 months. Older months mostly paid; this month about half paid.
  for stid in select id from public.students where school_id = sch and admission_no like 'DEMO-%' loop
    select monthly_fee into fee from public.classes where id=(select class_id from public.students where id=stid);
    for m in 0..3 loop
      mon := to_char(date_trunc('month', current_date) - (m||' months')::interval, 'YYYY-MM');
      amt := fee; insert into public.challans(school_id,campus_id,student_id,month,amount,discount,note) values (sch,camp,stid,mon,amt, case when abs(hashtext(stid::text))%7=0 then 500 else 0 end, null) returning id into ch;
      r := abs(hashtext(stid::text||mon)) % 100;
      if (m>0 and r < 88) or (m=0 and r < 50) then
        insert into public.payments(school_id,campus_id,challan_id,amount,method,receipt_no,paid_on)
        values (sch,camp,ch, amt - (select discount from public.challans where id=ch), case when r%3=0 then 'bank' else 'cash' end, 'DEMO-R-'||substr(ch::text,1,8), (date_trunc('month', current_date) - (m||' months')::interval)::date + 4 + r%10);
      end if;
    end loop;
  end loop;
  -- notices, leave, payroll, admissions
  insert into public.notices(school_id,campus_id,title,body,audience,created_at) values
   (sch,camp,'Welcome to the new term','We welcome all students and parents. Classes run from 8:00 am to 1:30 pm, Monday to Saturday.','all',now()-interval '20 days'),
   (sch,camp,'Parent-teacher meeting','A parent-teacher meeting will be held this Saturday from 9:00 am to 12:00 noon. Please bring the diary.','parents',now()-interval '6 days'),
   (sch,camp,'Fee reminder','Please pay this month''s fee before the 10th to avoid a late fee. Receipts are issued at the school office.','parents',now()-interval '3 days'),
   (sch,camp,'Staff meeting on Friday','All teaching staff to meet in the staff room at 1:45 pm on Friday to plan the mid-year assessment.','staff',now()-interval '2 days');
  insert into public.leaves(school_id,campus_id,staff_id,from_date,to_date,kind,reason,status) values
   (sch,camp,tstaff[2],current_date+3,current_date+4,'casual','Family function','pending'),
   (sch,camp,tstaff[5],current_date-12,current_date-11,'sick','Fever','approved'),
   (sch,camp,tstaff[7],current_date-30,current_date-29,'casual','Personal work','rejected');
  insert into public.payroll(school_id,campus_id,staff_id,month,base,absent_days,deductions,bonus,advance,eobi,tax,net,status,paid_on)
  select sch,camp,id,to_char(current_date - interval '1 month','YYYY-MM'),salary,0,0,0,0,0,0,salary,'paid',date_trunc('month',current_date)::date+2 from public.staff where school_id = sch and emp_no like 'DEMO-%';
  insert into public.admissions(school_id,campus_id,applicant_name,dob,guardian_name,guardian_phone,class_id,stage,notes) values
   (sch,camp,'Rania Siddiqui',date '2020-06-02','Adeel Siddiqui','0301-1112233',cls[1],'enquiry','Walk-in enquiry'),
   (sch,camp,'Hassan Ali',date '2019-01-15','Rizwan Ali','0302-2223344',cls[2],'documents','B-form received, awaiting previous result'),
   (sch,camp,'Mehwish Tariq',date '2018-09-09','Tariq Javed','0303-3334455',cls[3],'interview','Interview on Thursday'),
   (sch,camp,'Subhan Qadir',date '2017-11-20','Qadir Hussain','0304-4445566',cls[4],'accepted','Fee voucher issued'),
   (sch,camp,'Anaya Farooq',date '2018-04-04','Farooq Ahmed','0305-5556677',cls[3],'rejected','Seats full'),
   (sch,camp,'Danish Rauf',date '2019-07-30','Rauf Anwar','0306-6667788',cls[2],'enquiry','Phone enquiry');
  -- diary for yesterday
  for c in 1..6 loop
    insert into public.diary_entries(school_id,campus_id,class_id,subject_id,date,classwork_en,classwork_ur,homework_en,homework_ur,source)
    select sch,camp,cls[c],id,current_date-1,
      case name when 'Maths' then 'Practised addition and subtraction with carrying.' else 'Read the lesson aloud and discussed new words.' end,
      case name when 'Maths' then 'جمع اور تفریق کی مشق کی گئی۔' else 'سبق بلند آواز سے پڑھا گیا اور نئے الفاظ پر بات ہوئی۔' end,
      case name when 'Maths' then 'Solve exercise 2.3 on page 24.' else 'Write five new words with their meanings.' end,
      case name when 'Maths' then 'صفحہ 24 پر مشق 2.3 حل کریں۔' else 'پانچ نئے الفاظ معنی کے ساتھ لکھیں۔' end, 'manual'
    from public.subjects where class_id=cls[c] and name in ('Maths','English');
  end loop;
  -- a published MCQ test for Class 1 so the parent portal has one
  insert into public.mcq_tests(school_id,campus_id,class_id,subject_id,title,questions,published)
  select sch,camp,cls[1],id,'Maths quiz: Numbers',
    '[{"q":"What is 7 + 5?","options":["10","11","12","13"]},{"q":"What is 15 - 6?","options":["8","9","10","11"]},{"q":"Which number is the largest?","options":["45","54","39","49"]},{"q":"What is 3 x 4?","options":["7","10","12","14"]}]'::jsonb, true
  from public.subjects where class_id=cls[1] and name='Maths' limit 1 returning id into ex;
  insert into public.mcq_keys(test_id,school_id,campus_id,class_id,answers) values (ex,sch,camp,cls[1],'[{"a":2,"why":"7 + 5 = 12"},{"a":1,"why":"15 - 6 = 9"},{"a":1,"why":"54 is the largest"},{"a":2,"why":"3 x 4 = 12"}]'::jsonb);
end $$;


-- Removes a school and everything that belongs to it (children before parents, repeated until nothing is left). The append-only audit log keeps its history.
create function public.dev_delete_school(sch uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t text; pass int; left_over int := 0;
begin
  for pass in 1..15 loop
    for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('schools', 'campuses', 'audit_log', 'dev_audit')
               and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'school_id' and not a.attisdropped) loop
      begin
        execute format('delete from public.%I where school_id = $1', t) using sch;
      exception when foreign_key_violation then null;      -- a later pass will remove what blocks it
      end;
    end loop;
  end loop;
  delete from public.campuses where school_id = sch;
  delete from public.schools where id = sch;
  return jsonb_build_object('deleted', true);
end $$;

revoke all on function public.dev_create_school(text, text, text) from public, anon, authenticated;
revoke all on function public.dev_seed_demo(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dev_delete_school(uuid) from public, anon, authenticated;
grant execute on function public.dev_create_school(text, text, text) to service_role;
grant execute on function public.dev_seed_demo(uuid, uuid) to service_role;
grant execute on function public.dev_delete_school(uuid) to service_role;
