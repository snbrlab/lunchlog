// 카카오 도메인 화이트리스트 — 사용자 입력 URL 을 kakao 도메인으로만 제한 (stored-XSS/피싱 방지).
export function isAllowedKakaoUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === 'place.map.kakao.com' || u.hostname.endsWith('.kakao.com');
  } catch {
    return false;
  }
}

// 모바일 카카오맵 "공유하기"가 주는 kko.to 단축링크 — place id 가 안 담긴 순수 리다이렉트라
// URL 문자열만으로는 못 풀어냄. 한 번 follow 해서 최종 도착지(보통 place.map.kakao.com/{id})로
// 치환 — 단축링크는 나중에 만료될 수 있어 저장은 항상 canonical URL로.
const SHORT_URL_HOSTS = new Set(['kko.to']);

export async function resolveKakaoUrl(url: string): Promise<string> {
  let hostname: string;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return url; // URL 아님 (plain place id 등) — 그대로 반환, 호출부에서 계속 처리
  }
  if (!SHORT_URL_HOSTS.has(hostname)) return url;

  try {
    const res = await fetch(url, { redirect: 'follow', cache: 'no-store' });
    return isAllowedKakaoUrl(res.url) ? res.url : url;
  } catch {
    return url; // 실패하면 원본 유지 — isAllowedKakaoUrl 이 kko.to 를 거부하므로 안전하게 막힘
  }
}
