# Schoolsbell database schema

Generated from the live database (PostgreSQL 17, Supabase). 36 tables, every one with row level security. `PK` = primary key, `→ table.column` = foreign key.
Every school table carries `school_id` (and most `campus_id`), which is how schools are kept apart. See `supabase/migrations/` for the exact definitions, policies and triggers.

## Tenancy & access

### `schools`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| name | text | no |  |
| slug | text | no |  |
| brand | jsonb | no |  |
| created_at | timestamp with time zone | no |  |
| status | text | no |  |
| contact | text | yes |  |
| source | text | no |  |

### `campuses`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| name | text | no |  |
| address | text | yes |  |
| brand | jsonb | no |  |
| created_at | timestamp with time zone | no |  |

### `profiles`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | yes | → campuses.id |
| role | text | no |  |
| full_name | text | no |  |
| must_change_password | boolean | no |  |
| created_at | timestamp with time zone | no |  |

### `role_permissions`

| Column | Type | Null | Notes |
|---|---|---|---|
| school_id | uuid | no | PK, → schools.id |
| role | text | no | PK |
| module | text | no | PK |
| can_view | boolean | no |  |
| can_add | boolean | no |  |
| can_edit | boolean | no |  |
| can_approve | boolean | no |  |
| can_download | boolean | no |  |

### `developers`

| Column | Type | Null | Notes |
|---|---|---|---|
| email | text | no | PK |
| full_name | text | yes |  |
| added_by | text | yes |  |
| created_at | timestamp with time zone | no |  |

### `dev_audit`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | bigint | no | PK |
| at | timestamp with time zone | no |  |
| actor_email | text | no |  |
| action | text | no |  |
| target | text | yes |  |
| detail | jsonb | yes |  |

### `audit_log`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | bigint | no | PK |
| school_id | uuid | yes |  |
| campus_id | uuid | yes |  |
| actor | uuid | yes |  |
| action | text | no |  |
| table_name | text | yes |  |
| row_id | text | yes |  |
| detail | jsonb | yes |  |
| at | timestamp with time zone | no |  |

## People

### `students`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | yes | → classes.id |
| admission_no | text | yes |  |
| roll_no | text | yes |  |
| full_name | text | no |  |
| gender | text | yes |  |
| dob | date | yes |  |
| guardian_name | text | yes |  |
| guardian_phone | text | yes |  |
| address | text | yes |  |
| status | text | no |  |
| created_at | timestamp with time zone | no |  |
| guardian_email | text | yes |  |
| full_name_ur | text | yes |  |

### `student_guardians`

| Column | Type | Null | Notes |
|---|---|---|---|
| student_id | uuid | no | PK, → students.id |
| user_id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| status | text | no |  |

### `staff`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| user_id | uuid | yes |  |
| emp_no | text | yes |  |
| full_name | text | no |  |
| designation | text | yes |  |
| department | text | yes |  |
| phone | text | yes |  |
| cnic | text | yes |  |
| address | text | yes |  |
| salary | numeric | no |  |
| join_date | date | yes |  |
| status | text | no |  |
| created_at | timestamp with time zone | no |  |

### `face_consents`

| Column | Type | Null | Notes |
|---|---|---|---|
| student_id | uuid | no | PK, → students.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| given_by | text | no |  |
| given_on | date | no |  |
| withdrawn_on | date | yes |  |

### `face_templates`

| Column | Type | Null | Notes |
|---|---|---|---|
| student_id | uuid | no | PK, → students.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | yes | → classes.id |
| descriptor | jsonb | no |  |
| enrolled_at | timestamp with time zone | no |  |

## Classes & timetable

### `classes`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| name | text | no |  |
| section | text | no |  |
| class_teacher | uuid | yes | → staff.id |
| monthly_fee | numeric | no |  |

### `subjects`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| name | text | no |  |
| teacher_id | uuid | yes | → staff.id |

### `rooms`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| name | text | no |  |

### `timetable`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| day | smallint | no |  |
| period | smallint | no |  |
| subject_id | uuid | no | → subjects.id |
| room_id | uuid | yes | → rooms.id |

### `cover_assignments`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| date | date | no |  |
| class_id | uuid | no | → classes.id |
| period | smallint | no |  |
| absent_staff | uuid | yes | → staff.id |
| cover_staff | uuid | yes | → staff.id |
| subject_name | text | yes |  |

## Attendance & leave

### `attendance`

| Column | Type | Null | Notes |
|---|---|---|---|
| student_id | uuid | no | PK, → students.id |
| date | date | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | yes | → classes.id |
| status | text | no |  |
| method | text | no |  |

### `staff_attendance`

| Column | Type | Null | Notes |
|---|---|---|---|
| staff_id | uuid | no | PK, → staff.id |
| date | date | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| status | text | no |  |

### `leaves`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| staff_id | uuid | no | → staff.id |
| from_date | date | no |  |
| to_date | date | no |  |
| kind | text | yes |  |
| reason | text | yes |  |
| status | text | no |  |
| decided_by | uuid | yes |  |
| created_at | timestamp with time zone | no |  |

## Exams & academics

### `exams`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| name | text | no |  |
| exam_date | date | yes |  |
| total | numeric | no |  |
| published | boolean | no |  |

### `marks`

| Column | Type | Null | Notes |
|---|---|---|---|
| exam_id | uuid | no | PK, → exams.id |
| student_id | uuid | no | PK, → students.id |
| subject_id | uuid | no | PK, → subjects.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | yes | → classes.id |
| obtained | numeric | yes |  |
| reason | text | yes |  |
| source | text | no |  |

### `report_remarks`

| Column | Type | Null | Notes |
|---|---|---|---|
| exam_id | uuid | no | PK, → exams.id |
| student_id | uuid | no | PK, → students.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | yes | → classes.id |
| remark_en | text | yes |  |
| remark_ur | text | yes |  |
| source | text | no |  |

### `question_papers`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| subject_id | uuid | yes | → subjects.id |
| title | text | no |  |
| chapters | text | yes |  |
| body | jsonb | no |  |
| source | text | no |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone | no |  |

### `lesson_plans`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| subject_id | uuid | yes | → subjects.id |
| kind | text | no |  |
| title | text | no |  |
| period | text | yes |  |
| body | jsonb | no |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone | no |  |

### `mcq_tests`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| subject_id | uuid | yes | → subjects.id |
| title | text | no |  |
| questions | jsonb | no |  |
| published | boolean | no |  |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone | no |  |

### `mcq_keys`

| Column | Type | Null | Notes |
|---|---|---|---|
| test_id | uuid | no | PK, → mcq_tests.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| answers | jsonb | no |  |

### `mcq_attempts`

| Column | Type | Null | Notes |
|---|---|---|---|
| test_id | uuid | no | PK, → mcq_tests.id |
| student_id | uuid | no | PK, → students.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| score | integer | no |  |
| total | integer | no |  |
| answers | jsonb | no |  |
| taken_at | timestamp with time zone | no |  |

### `diary_entries`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| class_id | uuid | no | → classes.id |
| subject_id | uuid | no | → subjects.id |
| date | date | no |  |
| classwork_en | text | yes |  |
| classwork_ur | text | yes |  |
| homework_en | text | yes |  |
| homework_ur | text | yes |  |
| source | text | no |  |
| created_by | uuid | yes |  |

## Fees & payroll

### `challans`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| student_id | uuid | no | → students.id |
| month | text | no |  |
| amount | numeric | no |  |
| discount | numeric | no |  |
| note | text | yes |  |
| created_at | timestamp with time zone | no |  |

### `payments`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| challan_id | uuid | no | → challans.id |
| amount | numeric | no |  |
| method | text | yes |  |
| receipt_no | text | yes |  |
| received_by | uuid | yes |  |
| paid_on | date | no |  |
| voided_at | timestamp with time zone | yes |  |
| void_reason | text | yes |  |

### `refunds`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| payment_id | uuid | no | → payments.id |
| amount | numeric | no |  |
| reason | text | no |  |
| status | text | no |  |
| requested_by | uuid | yes |  |
| approved_by | uuid | yes |  |

### `payroll`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| staff_id | uuid | no | → staff.id |
| month | text | no |  |
| base | numeric | no |  |
| absent_days | integer | no |  |
| deductions | numeric | no |  |
| bonus | numeric | no |  |
| advance | numeric | no |  |
| eobi | numeric | no |  |
| tax | numeric | no |  |
| net | numeric | no |  |
| status | text | no |  |
| paid_on | date | yes |  |

## Admissions & notices

### `admissions`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| applicant_name | text | no |  |
| dob | date | yes |  |
| guardian_name | text | no |  |
| guardian_phone | text | yes |  |
| guardian_email | text | yes |  |
| class_id | uuid | yes | → classes.id |
| stage | text | no |  |
| interview_at | timestamp with time zone | yes |  |
| notes | text | yes |  |
| student_id | uuid | yes | → students.id |
| created_at | timestamp with time zone | no |  |

### `admission_documents`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| admission_id | uuid | no | → admissions.id |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | no | → campuses.id |
| kind | text | no |  |
| received | boolean | no |  |

### `notices`

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | no | PK |
| school_id | uuid | no | → schools.id |
| campus_id | uuid | yes | → campuses.id |
| title | text | no |  |
| body | text | no |  |
| audience | text | no |  |
| class_id | uuid | yes | → classes.id |
| created_by | uuid | yes |  |
| created_at | timestamp with time zone | no |  |
