import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { fetchAllRows } from '@/lib/supabase/paginate';
import UsersTable from './UsersTable';

interface Row {
  id: string;
  email: string;
  name: string;
  role: 'member' | 'admin';
  department: string | null;
  building: { name: string } | null;
}

interface DeletedRow {
  id: string;
  name: string;
  email: string;
  role: 'member' | 'admin';
  deleted_by_name: string;
  created_at: string;
}

export default async function AdminUsersPage() {
  // admin 가드는 (app)/admin/layout 에서 했지만 한 번 더 (D50: email 노출 보호)
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: me } = await supabase
    .from('users')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (me?.role !== 'admin') redirect('/map');

  // service-role 로 email 까지 fetch (column GRANT 우회). 1000건 PostgREST 캡 대응은 fetchAllRows.
  const sa = getSupabaseAdminClient();
  const rows = await fetchAllRows<Row>((from, to) =>
    sa
      .from('users')
      .select(
        'id, email, name, role, department, building:office_buildings!users_building_id_fkey ( name )',
      )
      .order('created_at', { ascending: false })
      .range(from, to) as unknown as PromiseLike<{ data: Row[] | null }>,
  );

  // D90: 탈퇴 이력
  const { data: deletedRows } = await sa
    .from('deleted_users_log')
    .select('id, name, email, role, deleted_by_name, created_at')
    .order('created_at', { ascending: false })
    .limit(200);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-8">
      <h1 className="mb-2 text-xl font-semibold tracking-tight text-fg">사용자 관리</h1>
      <p className="mb-6 text-xs text-fg-muted">
        admin 권한 부여/회수. 본인 admin 권한 회수는 다른 admin 만 가능. 총 {rows.length}명
      </p>
      <UsersTable rows={rows} currentUserId={user?.id ?? ''} />

      {/* D90: 탈퇴 이력 — 삭제돼도 제보/commit/issue 는 보존되지만, "누가 언제 탈퇴했는지" 흔적용 */}
      <section className="mt-10">
        <h2 className="mb-2 text-sm font-semibold text-fg">🗑 탈퇴 이력 ({(deletedRows ?? []).length})</h2>
        {(deletedRows ?? []).length === 0 ? (
          <p className="rounded-lg border border-border bg-surface px-4 py-6 text-center text-xs text-fg-muted">
            아직 탈퇴 처리된 사용자가 없어요.
          </p>
        ) : (
          <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
            {(deletedRows as DeletedRow[]).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-2.5 text-xs">
                <span className="font-medium text-fg">{d.name}</span>
                <span className="text-fg-muted">{d.email}</span>
                {d.role === 'admin' && (
                  <span className="rounded bg-fg/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-fg">
                    admin
                  </span>
                )}
                <span className="ml-auto text-fg-muted">
                  {new Date(d.created_at).toLocaleDateString('ko-KR')} · {d.deleted_by_name} 처리
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
