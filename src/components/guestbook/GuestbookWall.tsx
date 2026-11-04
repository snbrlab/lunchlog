'use client';

// D89: 방명록 — ReportThread.tsx 를 단순화한 flat 카드 리스트(턴/ping-pong 없음) + composer.
// 전체공개, 본인 프로필엔 composer 숨김.

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { addGuestbookEntry, deleteGuestbookEntry } from '@/lib/guestbook/actions';
import { formatRelativeTime } from '@/lib/format-time';
import { resolveAvatarEmoji } from '@/lib/avatar-emoji';

export interface GuestbookEntry {
  id: string;
  body: string;
  created_at: string;
  author: {
    id: string;
    name: string;
    avatar_color: string;
    avatar_emoji: string | null;
  } | null;
}

interface Props {
  profileId: string;
  entries: GuestbookEntry[];
  viewerId: string | null; // 비로그인이면 null
  isOwner: boolean;
  maxBody?: number;
}

const MAX_DEFAULT = 200;

export function GuestbookWall({
  profileId,
  entries,
  viewerId,
  isOwner,
  maxBody = MAX_DEFAULT,
}: Props) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!body.trim()) return;
    setError(null);
    startTransition(async () => {
      const r = await addGuestbookEntry(profileId, body);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setBody('');
      router.refresh();
    });
  }

  function remove(entryId: string) {
    startTransition(async () => {
      const r = await deleteGuestbookEntry(entryId);
      if (!r.ok) {
        alert(r.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {entries.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface px-4 py-6 text-center text-xs text-fg-muted">
          아직 방명록이 비어있어요. 첫 글을 남겨보세요!
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {entries.map((e) => (
            <EntryCard
              key={e.id}
              entry={e}
              canDelete={viewerId === e.author?.id || isOwner}
              onDelete={() => remove(e.id)}
            />
          ))}
        </ol>
      )}

      {isOwner ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-center text-[11px] text-fg-muted">
          내 방명록엔 글을 남길 수 없어요 — 동료가 남겨줄 거예요 💌
        </p>
      ) : viewerId ? (
        <div className="rounded-lg border border-border bg-bg p-2">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={maxBody}
            disabled={pending}
            placeholder="고마운 마음, 응원 한마디를 남겨보세요"
            className="w-full resize-none rounded bg-transparent px-2 py-1.5 text-sm outline-none disabled:opacity-50"
          />
          <div className="mt-1 flex items-center justify-end gap-2 text-[11px]">
            <span className="text-fg-muted/60">
              {body.length}/{maxBody}
            </span>
            <button
              type="button"
              onClick={submit}
              disabled={pending || !body.trim()}
              className="rounded bg-fg px-3 py-1 text-xs font-semibold text-bg transition hover:opacity-90 disabled:opacity-40"
            >
              {pending ? '남기는 중…' : '💌 남기기'}
            </button>
          </div>
          {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}
        </div>
      ) : null}
    </div>
  );
}

function EntryCard({
  entry,
  canDelete,
  onDelete,
}: {
  entry: GuestbookEntry;
  canDelete: boolean;
  onDelete: () => void;
}) {
  const authorName = entry.author?.name ?? '(탈퇴한 사용자)';
  const avatarEmoji = entry.author
    ? resolveAvatarEmoji(entry.author.avatar_emoji, authorName + entry.author.id)
    : '🙂';

  return (
    <li className="flex items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2.5">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base"
        style={{ backgroundColor: entry.author?.avatar_color ?? '#e5e7eb' }}
        aria-hidden
      >
        {avatarEmoji}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[11px] text-fg-muted">
          <span className="font-semibold text-fg">{authorName}</span>
          <span>·</span>
          <span>{formatRelativeTime(new Date(entry.created_at))}</span>
        </div>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-fg">{entry.body}</p>
      </div>
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label="방명록 글 삭제"
          className="shrink-0 rounded p-1 text-fg-muted hover:bg-fg/5 hover:text-rose-600"
        >
          ✕
        </button>
      )}
    </li>
  );
}
