'use server';

// D89: 방명록 — 프로필에 남기는 공개 감사/응원 쪽지. 스레드 없는 flat 글.

import { createSupabaseServerClient } from '@/lib/supabase/server';

const MAX_BODY = 200;

export type AddGuestbookEntryResult = { ok: true; id: string } | { ok: false; message: string };

export async function addGuestbookEntry(
  profileId: string,
  body: string,
): Promise<AddGuestbookEntryResult> {
  const trimmed = body.trim();
  if (!trimmed) return { ok: false, message: '내용을 입력해주세요' };
  if (trimmed.length > MAX_BODY) {
    return { ok: false, message: `${MAX_BODY}자 이내로 입력해주세요` };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: '로그인이 필요해요' };
  if (user.id === profileId) {
    return { ok: false, message: '내 프로필엔 글을 남길 수 없어요' };
  }

  const { data: inserted, error } = await supabase
    .from('guestbook_entries')
    .insert({ profile_id: profileId, author_id: user.id, body: trimmed })
    .select('id')
    .single();
  if (error) return { ok: false, message: error.message };
  return { ok: true, id: inserted.id };
}

export type DeleteGuestbookEntryResult = { ok: true } | { ok: false; message: string };

export async function deleteGuestbookEntry(entryId: string): Promise<DeleteGuestbookEntryResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: '로그인이 필요해요' };

  // RLS (작성자 본인 또는 벽 주인)가 권한을 거름 — 매치 없으면 0행 삭제.
  const { error, count } = await supabase
    .from('guestbook_entries')
    .delete({ count: 'exact' })
    .eq('id', entryId);
  if (error) return { ok: false, message: error.message };
  if (!count) return { ok: false, message: '삭제 권한이 없어요' };
  return { ok: true };
}
