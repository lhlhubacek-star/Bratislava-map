const Events = (() => {
  const PROXY = 'https://api.allorigins.win/raw?url=';

  // RSS feeds to try – failures are silently skipped
  const FEEDS = [
    { id: 'bkis',       name: 'BKIS',          icon: '🎭', color: '#7c3aed',
      url: 'https://www.bkis.sk/feed/' },
    { id: 'kamsdetmi',  name: 'Kam s deťmi',   icon: '👨‍👩‍👧', color: '#0891b2',
      url: 'https://kamsdetmi.sk/feed/' },
    { id: 'kamdomesta', name: 'Kam do mesta',  icon: '🌆', color: '#16a34a',
      url: 'https://kamdomesta.sk/feed/' },
    { id: 'mestoba',    name: 'Mesto BA',      icon: '🏛', color: '#b45309',
      url: 'https://bratislava.sk/feed/' },
    { id: 'ajdnes',     name: 'AJdnes',        icon: '📰', color: '#dc2626',
      url: 'https://www.ajdnes.sk/rss.php?kraj=bratislava' },
  ];

  let tmKey = localStorage.getItem('tm_key') || '';
  let allEvents = [];
  let activeFilter = 'week';

  // ── Helpers ──────────────────────────────────────────────────────────

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getText(el, tag) {
    return el.querySelector(tag)?.textContent?.trim() || null;
  }

  function stripHtml(s) {
    return (s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function formatDate(d) {
    if (!d || isNaN(d)) return '';
    const now = new Date();
    const tmr = new Date(now); tmr.setDate(tmr.getDate() + 1);
    const isToday    = d.toDateString() === now.toDateString();
    const isTomorrow = d.toDateString() === tmr.toDateString();
    const day = isToday ? 'Dnes' : isTomorrow ? 'Zajtra'
      : d.toLocaleDateString('sk-SK', { weekday: 'short', day: 'numeric', month: 'short' });
    const time = (d.getHours() || d.getMinutes())
      ? ' ' + d.toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' })
      : '';
    return day + time;
  }

  // ── RSS parsing ───────────────────────────────────────────────────────

  function parseItem(item, feed) {
    const title = getText(item, 'title');
    if (!title) return null;

    const url = getText(item, 'link') || item.querySelector('guid')?.textContent?.trim();

    // Date: try common event-calendar custom fields, then pubDate
    const rawDate =
      getText(item, 'start_date') ||
      getText(item, 'event_start') ||
      getText(item, 'EventStartDate') ||
      getText(item, 'startDate') ||
      getText(item, 'pubDate');

    const date = rawDate ? new Date(rawDate) : null;

    // Skip items clearly in the past (>2 days old)
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 2);
    if (date && !isNaN(date) && date < cutoff) return null;

    const rawDesc = getText(item, 'description') || getText(item, 'summary') || '';
    const desc = stripHtml(rawDesc).slice(0, 160) || null;

    // Image from enclosure or media:content
    const enc = item.querySelector('enclosure[type^="image"]');
    const med = item.querySelector('content');
    const image = enc?.getAttribute('url') || med?.getAttribute('url') || null;

    const category = getText(item, 'category');

    return { title: title.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
      url, date: (date && !isNaN(date)) ? date : null,
      desc, image, category, feed };
  }

  async function fetchFeed(feed) {
    const res = await fetch(PROXY + encodeURIComponent(feed.url),
      { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Not valid XML');
    const items = [...xml.querySelectorAll('item, entry')];
    return items.map(i => parseItem(i, feed)).filter(Boolean);
  }

  // ── Ticketmaster Discovery API ────────────────────────────────────────

  async function fetchTicketmaster(key) {
    const start = new Date().toISOString().slice(0, 19) + 'Z';
    const params = new URLSearchParams({
      countryCode: 'SK', city: 'Bratislava',
      size: 20, sort: 'date,asc',
      startDateTime: start,
      apikey: key,
    });
    const res = await fetch(
      `https://app.ticketmaster.com/discovery/v2/events.json?${params}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) throw new Error('TM HTTP ' + res.status);
    const data = await res.json();
    if (data.fault) throw new Error(data.fault.faultstring);

    const TM_FEED = { id: 'ticketmaster', name: 'Ticketmaster', icon: '🎫', color: '#026cdf' };
    return (data._embedded?.events || []).map(e => {
      const ds = e.dates?.start;
      const dtStr = ds?.dateTime || (ds?.localDate
        ? `${ds.localDate}T${ds.localTime || '00:00:00'}` : null);
      const venue = e._embedded?.venues?.[0];
      const img = e.images?.sort((a, b) => b.width - a.width)
        .find(i => i.width >= 200)?.url || null;
      const cls = e.classifications?.[0];
      const cat = [cls?.segment?.name, cls?.genre?.name].filter(Boolean).join(' · ');
      return {
        title: e.name,
        url: e.url,
        date: dtStr ? new Date(dtStr) : null,
        desc: venue?.name ? `📍 ${venue.name}` : null,
        image: img, category: cat || null,
        feed: TM_FEED,
      };
    });
  }

  // ── Render ────────────────────────────────────────────────────────────

  function applyFilter(events) {
    const now = new Date();
    const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 1);
    const future = events.filter(e => !e.date || e.date >= cutoff);
    if (activeFilter === 'today') {
      return future.filter(e => !e.date || e.date.toDateString() === now.toDateString());
    }
    if (activeFilter === 'week') {
      const end = new Date(now); end.setDate(end.getDate() + 8);
      return future.filter(e => !e.date || e.date <= end);
    }
    return future;
  }

  function render() {
    const list  = document.getElementById('events-list');
    const empty = document.getElementById('events-empty');
    if (!list) return;

    const filtered = applyFilter(allEvents).slice(0, 35);

    if (!filtered.length) {
      list.innerHTML = '';
      if (empty) empty.style.display = 'block';
      return;
    }
    if (empty) empty.style.display = 'none';

    list.innerHTML = filtered.map(e => `
      <div class="ev-card" ${e.url ? `data-url="${esc(e.url)}"` : ''} role="button" tabindex="0">
        <div class="ev-top">
          <span class="ev-src" style="background:${e.feed.color}" title="${esc(e.feed.name)}">${e.feed.icon}</span>
          ${e.date ? `<span class="ev-date">${esc(formatDate(e.date))}</span>` : ''}
          ${e.category ? `<span class="ev-cat">${esc(e.category)}</span>` : ''}
        </div>
        <div class="ev-body">
          ${e.image ? `<img class="ev-thumb" src="${esc(e.image)}" alt="" loading="lazy">` : ''}
          <div class="ev-text">
            <div class="ev-title">${esc(e.title)}</div>
            ${e.desc ? `<div class="ev-desc">${esc(e.desc)}</div>` : ''}
          </div>
        </div>
        ${e.url ? `<a class="ev-open" href="${esc(e.url)}" target="_blank" rel="noopener" title="Otvoriť" onclick="event.stopPropagation()">↗</a>` : ''}
      </div>
    `).join('');

    list.querySelectorAll('.ev-card[data-url]').forEach(card => {
      card.addEventListener('click', () => window.open(card.dataset.url, '_blank'));
      card.addEventListener('keydown', e => { if (e.key === 'Enter') window.open(card.dataset.url, '_blank'); });
    });
  }

  function setSourceBadges(loaded, failed) {
    const el = document.getElementById('events-sources');
    if (!el) return;
    el.innerHTML = [
      ...loaded.map(n => `<span class="ev-badge ev-ok" title="Načítané">${n}</span>`),
      ...failed.map(n => `<span class="ev-badge ev-fail" title="Nedostupné">${n}</span>`),
    ].join('');
  }

  // ── Load ──────────────────────────────────────────────────────────────

  async function load() {
    const loadEl = document.getElementById('events-loading');
    const listEl = document.getElementById('events-list');
    const emptyEl = document.getElementById('events-empty');
    if (loadEl)  loadEl.style.display = 'flex';
    if (listEl)  listEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = 'none';
    allEvents = [];

    const sources = [...FEEDS, ...(tmKey ? ['TM'] : [])];
    const settled = await Promise.allSettled([
      ...FEEDS.map(f => fetchFeed(f)),
      ...(tmKey ? [fetchTicketmaster(tmKey)] : []),
    ]);

    const loaded = [], failed = [];
    settled.forEach((r, i) => {
      const name = i < FEEDS.length ? FEEDS[i].name : 'Ticketmaster';
      if (r.status === 'fulfilled') {
        allEvents.push(...r.value);
        if (r.value.length) loaded.push(name);
        else failed.push(name + ' (0)');
      } else {
        failed.push(name);
        console.warn('Events feed failed:', name, r.reason?.message);
      }
    });

    allEvents.sort((a, b) => {
      if (!a.date) return 1; if (!b.date) return -1;
      return a.date - b.date;
    });

    setSourceBadges(loaded, failed);
    if (loadEl) loadEl.style.display = 'none';
    render();
  }

  // ── Init ──────────────────────────────────────────────────────────────

  function init() {
    tmKey = localStorage.getItem('tm_key') || '';
    const keyInput = document.getElementById('tm-key-input');
    if (keyInput && tmKey) keyInput.value = tmKey;

    document.querySelectorAll('[data-efilter]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-efilter]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.dataset.efilter;
        render();
      });
    });

    document.getElementById('tm-key-save')?.addEventListener('click', () => {
      const val = document.getElementById('tm-key-input')?.value.trim() || '';
      tmKey = val;
      localStorage.setItem('tm_key', val);
      load();
    });

    document.getElementById('events-refresh')?.addEventListener('click', load);
  }

  return { init, load };
})();
