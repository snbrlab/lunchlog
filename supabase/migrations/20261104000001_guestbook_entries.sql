-- D89: 방명록(guestbook) — 프로필에 남기는 공개 감사/응원 쪽지.
-- D40 답글 commit 과 의도적으로 분리: 리뷰(commit) 로그엔 전혀 안 끼고, 그 사람 프로필에만
-- flat 리스트로 쌓인다. 전체공개(review_reactions 패턴), 답글/스레드 없음.

create table guestbook_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references users(id) on delete cascade, -- 벽 주인
  author_id uuid not null references users(id) on delete cascade,  -- 쓴 사람
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);

create index idx_guestbook_entries_profile on guestbook_entries(profile_id, created_at desc);

alter table guestbook_entries enable row level security;

-- SELECT: 전체공개 (로그인 유저 누구나 — 땡큐트리 톤)
create policy "guestbook: read all auth" on guestbook_entries
  for select to authenticated
  using (true);

-- INSERT: 본인 명의로만 + 본인 프로필엔 못 씀
create policy "guestbook: insert self not own profile" on guestbook_entries
  for insert to authenticated
  with check (author_id = auth.uid() and profile_id <> auth.uid());

-- DELETE: 작성자 본인 또는 그 벽의 주인 (모더레이션)
create policy "guestbook: delete author or owner" on guestbook_entries
  for delete to authenticated
  using (author_id = auth.uid() or profile_id = auth.uid());

grant select, insert, delete on guestbook_entries to authenticated;

-- notifications type 확장: guestbook_entry
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications
  add constraint notifications_type_check
  check (type in (
    'report_update', 'review_reply', 'signup_request_new', 'report_new',
    'report_comment', 'badge_earned', 'region_champion', 'mention',
    'pull_request_new', 'pull_request_resolved', 'issue_answer', 'issue_mention',
    'guestbook_entry'
  ));

-- 글 insert → 벽 주인에게 노티 (본인은 애초에 insert 정책에서 막힘 — 방어적으로 재확인)
create or replace function notify_on_guestbook_entry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author_name text;
begin
  if new.profile_id = new.author_id then
    return new;
  end if;

  select name into v_author_name from users where id = new.author_id;

  insert into notifications (user_id, type, payload)
  values (
    new.profile_id,
    'guestbook_entry',
    jsonb_build_object(
      'entry_id', new.id,
      'profile_id', new.profile_id,
      'author_id', new.author_id,
      'author_name', v_author_name,
      'preview', left(new.body, 100)
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_guestbook_entry on guestbook_entries;
create trigger trg_guestbook_entry
after insert on guestbook_entries
for each row execute function notify_on_guestbook_entry();
