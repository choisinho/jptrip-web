// 오프라인(로밍·비행기 모드)에서도 열리도록 '암호화된 페이지'만 캐시한다. 평문은 캐시에 들어가지 않는다.
// 페이지 이동은 네트워크 우선(최대 6초), 실패하면 저장된 사본. __BUILD__는 빌드 때 배포 버전으로 바뀐다.
const BUILD = 'a36078d993cdbef5'
const CACHE = 'jptrip-web-' + BUILD
const FILES = ['./index.html', './manifest.webmanifest', './icon.svg']

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).then(r => {
        if (!r.ok) throw new Error(f + ' ' + r.status)
        return c.put(f, r)
      }))))
      .then(() => self.skipWaiting())
  )
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('jptrip-web') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})

function withTimeout(promise, ms) {
  return new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('timeout')), ms)
    promise.then(v => { clearTimeout(t); ok(v) }, err => { clearTimeout(t); no(err) })
  })
}

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return
  const url = new URL(req.url)
  if (url.searchParams.has('online-check')) return   // 앱의 최신 버전 확인은 캐시로 대신 응답하지 않는다
  const isPage = req.mode === 'navigate'
  const file = isPage ? './index.html' : FILES.find(f => new URL(f, location).pathname === url.pathname)
  if (!file) return
  e.respondWith((async () => {
    try {
      const res = await withTimeout(fetch(req, { cache: 'no-cache' }), isPage ? 6000 : 10000)
      if (res.ok) {
        const copy = res.clone()
        e.waitUntil(caches.open(CACHE).then(c => c.put(file, copy)))
        return res
      }
      throw new Error('status ' + res.status)
    } catch {
      const hit = await caches.match(file)
      if (hit) return hit
      return new Response('오프라인 사본이 없습니다. 인터넷에 연결된 상태에서 한 번 열어주세요.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    }
  })())
})
