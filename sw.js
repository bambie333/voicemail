/* バンビー ボイスメール：通知用 Service Worker
 * プッシュは中身なしで届くので、ここで最新の情報（未聴件数・最新の1件）を取りに行って通知を出す。
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function meta() {
  try {
    const c = await caches.open('vm-meta');
    const r = await c.match('meta');
    return r ? await r.json() : null;
  } catch (e) { return null; }
}

async function handlePush() {
  let info = null;
  const m = await meta();
  if (m && m.token && m.api) {
    try {
      const r = await fetch(m.api, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ fn: 'pushInfo', args: [m.token] })
      });
      const j = await r.json();
      if (j.ok) info = j.data;
    } catch (e) { /* 取れなくても通知は出す */ }
  }
  const latest = info && info.latest;
  const title = latest ? `${latest.senderName}さんから${latest.reply ? '返信' : '新着ボイスメール'}` : '新着ボイスメール';
  const body = latest
    ? ((latest.category && latest.category !== '返信' ? '【' + latest.category + '】' : '') + (latest.summary || 'タップして聞く')) +
      (info.unread > 1 ? `（未聴 ${info.unread}件）` : '')
    : 'タップして開きます';
  if (info && self.navigator && self.navigator.setAppBadge) {
    try { info.unread ? await self.navigator.setAppBadge(info.unread) : await self.navigator.clearAppBadge(); } catch (e) {}
  }
  // iPhone は「プッシュを受けたら必ず通知を出す」決まりなので、どんな場合も表示する
  await self.registration.showNotification(title, {
    body,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: 'vm-new',
    renotify: true,
    data: { id: latest ? latest.id : '' }
  });
}

self.addEventListener('push', e => e.waitUntil(handlePush()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  const url = new URL('./' + (id ? '?m=' + encodeURIComponent(id) : ''), self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      try {
        if (id) w.postMessage({ type: 'open', id });
        return await w.focus();
      } catch (err) {}
    }
    return self.clients.openWindow(url);
  })());
});
