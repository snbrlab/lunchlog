-- D90: 사용자 삭제 보존 범위 확대 + 탈퇴 이력.
--
-- D53 은 reviews/restaurants 는 보존(set null)하되 "favorites/notifications/reports 는
-- cascade 삭제"로 명시했었음. 실사용 중 문제 발견:
--   1) reports 는 제보 내용 자체라 D14 보존 원칙(퇴사자 기록 유지)에 어긋남 — cascade 삭제 중단.
--   2) issues 는 더 심각 — author 가 지워지면 issues 가 cascade 삭제되고, 그 밑의
--      issue_comments(다른 사람들이 쓴 답변!)까지 연쇄로 사라짐. 본인 글도 아닌
--      남의 답변이 collateral damage 로 삭제되는 버그.
-- 둘 다 reviews/restaurants 와 동일한 패턴(nullable + on delete set null)으로 통일.
--
-- 또한 사용자 삭제 시 users row 자체가 auth.users cascade 로 완전히 사라져서 "누가 언제
-- 탈퇴했는지" 흔적이 전혀 안 남았음 — deleted_users_log 로 스냅샷 보존.

-- 1) reports.author_id
alter table reports drop constraint if exists reports_author_id_fkey;
alter table reports alter column author_id drop not null;
alter table reports
  add constraint reports_author_id_fkey
  foreign key (author_id) references users(id) on delete set null;

-- 2) issues.author_id
alter table issues drop constraint if exists issues_author_id_fkey;
alter table issues alter column author_id drop not null;
alter table issues
  add constraint issues_author_id_fkey
  foreign key (author_id) references users(id) on delete set null;

-- 3) 탈퇴 이력 — 삭제 시점 스냅샷. user_id 는 FK 아님(그 시점 이후 users 에 없는 게 정상).
create table deleted_users_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,              -- 참고용 — FK 아님 (삭제된 유저라 대상이 없음)
  name text not null,
  email text not null,
  role text not null,
  deleted_by uuid references users(id) on delete set null,
  deleted_by_name text not null,      -- deleted_by 가 나중에 또 탈퇴해도 남도록 스냅샷
  created_at timestamptz not null default now()
);

create index idx_deleted_users_log_created on deleted_users_log(created_at desc);

alter table deleted_users_log enable row level security;

-- SELECT: admin 만 (이메일 포함돼 있어 민감)
create policy "deleted_users_log: read admin" on deleted_users_log
  for select to authenticated
  using (exists (select 1 from users where id = auth.uid() and role = 'admin'));

-- INSERT 정책 없음 — deleteUser() server action 이 service-role 로만 insert.
