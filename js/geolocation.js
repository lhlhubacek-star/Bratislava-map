const Geolocation = (() => {
  const RADIUS = 1000;
  const OVERPASS = 'https://overpass-api.de/api/interpreter';

  let map = null;
  let locateBtn = null;
  let userMarker = null;
  let accuracyCircle = null;
  let userLat = null;
  let userLng = null;

  // Interest score per tag combo (higher = more interesting)
  const SCORES = {
    'amenity=museum': 10,   'tourism=museum': 10,
    'historic=castle': 10,  'historic=archaeological_site': 9,
    'tourism=attraction': 9,'tourism=viewpoint': 9,
    'tourism=gallery': 8,   'amenity=theatre': 8,
    'amenity=arts_centre': 8,'historic=ruins': 8,
    'amenity=concert_hall': 8,
    'leisure=nature_reserve': 7, 'historic=monument': 7,
    'amenity=cinema': 6,    'leisure=garden': 6,
    'historic=memorial': 6, 'leisure=park': 5,
    'amenity=restaurant': 4,'amenity=cafe': 3,
    'amenity=bar': 2,       'amenity=pub': 2,
  };

  const CAT = {
    'amenity=museum':          { e: '🏛', l: 'Múzeum', c: '#7c3aed' },
    'tourism=museum':          { e: '🏛', l: 'Múzeum', c: '#7c3aed' },
    'tourism=gallery':         { e: '🖼', l: 'Galéria', c: '#8b5cf6' },
    'amenity=arts_centre':     { e: '🎨', l: 'Kultúrne centrum', c: '#9333ea' },
    'amenity=theatre':         { e: '🎭', l: 'Divadlo', c: '#c026d3' },
    'amenity=cinema':          { e: '🎬', l: 'Kino', c: '#db2777' },
    'amenity=concert_hall':    { e: '🎵', l: 'Koncertná sieň', c: '#be185d' },
    'tourism=attraction':      { e: '⭐', l: 'Atrakcia', c: '#f59e0b' },
    'tourism=viewpoint':       { e: '🔭', l: 'Výhľad', c: '#0891b2' },
    'historic=castle':         { e: '🏰', l: 'Hrad/Zámok', c: '#b45309' },
    'historic=ruins':          { e: '🏚', l: 'Ruiny', c: '#92400e' },
    'historic=monument':       { e: '🗿', l: 'Pamätník', c: '#d97706' },
    'historic=memorial':       { e: '🌹', l: 'Pamätné miesto', c: '#dc2626' },
    'historic=archaeological_site': { e: '⚗️', l: 'Arch. nálezisko', c: '#78350f' },
    'leisure=nature_reserve':  { e: '🌲', l: 'Prírodná rezervácia', c: '#15803d' },
    'leisure=park':            { e: '🌿', l: 'Park', c: '#16a34a' },
    'leisure=garden':          { e: '🌸', l: 'Záhrada', c: '#059669' },
    'amenity=restaurant':      { e: '🍽', l: 'Reštaurácia', c: '#dc2626' },
    'amenity=cafe':            { e: '☕', l: 'Kaviareň', c: '#92400e' },
    'amenity=bar':             { e: '🍺', l: 'Bar', c: '#b45309' },
    'amenity=pub':             { e: '🍺', l: 'Pub', c: '#b45309' },
  };

  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
      * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function fmtDist(m) {
    return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function tagScore(tags) {
    for (const [combo, score] of Object.entries(SCORES)) {
      const [k, v] = combo.split('=');
      if (tags[k] === v) return { score, combo };
    }
    return { score: 0, combo: null };
  }

  function buildQuery(lat, lng) {
    const a = `(around:${RADIUS},${lat},${lng})`;
    const pairs = [
      ['amenity','museum'],    ['tourism','gallery'],   ['tourism','museum'],
      ['tourism','attraction'],['tourism','viewpoint'],
      ['amenity','theatre'],   ['amenity','cinema'],    ['amenity','arts_centre'],
      ['amenity','concert_hall'],
      ['historic','monument'], ['historic','castle'],   ['historic','memorial'],
      ['historic','ruins'],    ['historic','archaeological_site'],
      ['leisure','park'],      ['leisure','garden'],    ['leisure','nature_reserve'],
      ['amenity','restaurant'],['amenity','cafe'],
      ['amenity','bar'],       ['amenity','pub'],
    ];
    const parts = pairs.map(([k, v]) =>
      `node["${k}"="${v}"]${a};way["${k}"="${v}"]${a};`
    ).join('');
    return `[out:json][timeout:20];(${parts});out center tags;`;
  }

  function renderList(pois) {
    const list = document.getElementById('nearby-list');
    const empty = document.getElementById('nearby-empty');
    if (!list) return;

    const items = pois
      .filter(p => p.score > 0)
      .sort((a, b) => (b.score - a.score) || (a.dist - b.dist))
      .slice(0, 30);

    if (!items.length) {
      list.innerHTML = '';
      if (empty) empty.style.display = 'block';
      return;
    }
    if (empty) empty.style.display = 'none';

    // Group by interest tier
    const tiers = [
      { min: 8, label: '⭐ Najzaujímavejšie' },
      { min: 5, label: '🌟 Zaujímavé' },
      { min: 1, label: '📍 V okolí' },
    ];

    let html = '';
    tiers.forEach(({ min, label }) => {
      const group = items.filter(p => p.score >= min && (tiers.find(t => t.min > min)
        ? p.score < tiers.find(t => t.min > min).min : true));
      if (!group.length) return;
      html += `<div class="nearby-group-label">${label}</div>`;
      group.forEach(p => {
        const info = CAT[p.combo] || { e: '📍', l: 'Miesto', c: '#6b7280' };
        const name = p.tags.name || p.tags['name:sk'] || p.tags['name:en'] || 'Bez názvu';
        const street = [p.tags['addr:street'], p.tags['addr:housenumber']].filter(Boolean).join(' ');
        const website = p.tags.website || p.tags['contact:website'] || '';
        const oh = p.tags.opening_hours || '';
        const cuisine = p.tags.cuisine ? ' · ' + p.tags.cuisine.replace(/_/g, ' ') : '';

        html += `
          <div class="nearby-item">
            <div class="ni-icon" style="background:${info.c}">${info.e}</div>
            <div class="ni-body">
              <div class="ni-name">${esc(name)}</div>
              <div class="ni-meta">${esc(info.l)}${esc(cuisine)}${street ? ' · ' + esc(street) : ''}</div>
              ${oh ? `<div class="ni-hours">🕐 ${esc(oh)}</div>` : ''}
            </div>
            <div class="ni-right">
              <span class="ni-dist">${fmtDist(p.dist)}</span>
              <div class="ni-actions">
                ${website ? `<a class="ni-btn" href="${esc(website.startsWith('http') ? website : 'https://' + website)}" target="_blank" rel="noopener" title="Webstránka">🌐</a>` : ''}
                <button class="ni-btn ni-fly" data-lat="${p.lat}" data-lng="${p.lng}" title="Zobraziť na mape">🗺</button>
              </div>
            </div>
          </div>
        `;
      });
    });

    list.innerHTML = html;
    list.querySelectorAll('.ni-fly').forEach(btn => {
      btn.addEventListener('click', () => {
        map.flyTo([+btn.dataset.lat, +btn.dataset.lng], 17, { duration: 1 });
      });
    });
  }

  async function fetchNearby(lat, lng) {
    const loadEl = document.getElementById('nearby-loading');
    const listEl = document.getElementById('nearby-list');
    const emptyEl = document.getElementById('nearby-empty');
    if (loadEl) loadEl.style.display = 'flex';
    if (listEl) listEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = 'none';

    try {
      const res = await fetch(OVERPASS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(buildQuery(lat, lng)),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      const pois = (data.elements || []).map(el => {
        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        if (!elLat || !elLon) return null;
        const { score, combo } = tagScore(el.tags || {});
        return { lat: elLat, lng: elLon, tags: el.tags || {},
          dist: haversine(lat, lng, elLat, elLon), score, combo };
      }).filter(Boolean);

      renderList(pois);
    } catch (e) {
      console.error('Nearby error:', e);
      if (listEl) listEl.innerHTML = '<div class="nearby-error">Chyba načítania. Skúste znova.</div>';
    } finally {
      if (loadEl) loadEl.style.display = 'none';
    }
  }

  function placeMarker(lat, lng, accuracy) {
    if (accuracyCircle) map.removeLayer(accuracyCircle);
    if (userMarker) map.removeLayer(userMarker);

    accuracyCircle = L.circle([lat, lng], {
      radius: accuracy, color: '#4f8ef7',
      fillColor: '#4f8ef7', fillOpacity: 0.08, weight: 1,
    }).addTo(map);

    userMarker = L.marker([lat, lng], {
      icon: L.divIcon({
        className: '',
        html: '<div class="user-dot"><div class="user-pulse"></div></div>',
        iconSize: [20, 20], iconAnchor: [10, 10],
      }),
      zIndexOffset: 1000,
    }).bindPopup('📍 Vaša poloha').addTo(map);
  }

  function updateHeader(lat, lng, accuracy) {
    const el = document.getElementById('nearby-location-info');
    if (!el) return;
    const t = new Date().toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
    el.innerHTML = `
      <div class="nearby-coords">📍 ${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E</div>
      <div class="nearby-acc">Presnosť ±${Math.round(accuracy)} m · ${t}</div>
    `;
  }

  function switchToNearbyTab() {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.querySelector('[data-tab="nearby"]')?.classList.add('active');
    document.getElementById('tab-nearby')?.classList.add('active');
  }

  function setState(s) {
    if (locateBtn) locateBtn.dataset.state = s || '';
  }

  async function locate() {
    if (!navigator.geolocation) {
      alert('Váš prehliadač nepodporuje geolokáciu.');
      return;
    }

    // If already located, just fly back
    if (userLat && userLng) {
      map.flyTo([userLat, userLng], 15, { duration: 1.2 });
      switchToNearbyTab();
      return;
    }

    setState('loading');
    navigator.geolocation.getCurrentPosition(
      async pos => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        userLat = lat; userLng = lng;
        setState('active');
        placeMarker(lat, lng, accuracy);
        map.flyTo([lat, lng], 15, { duration: 1.2 });
        switchToNearbyTab();
        updateHeader(lat, lng, accuracy);
        await fetchNearby(lat, lng);
      },
      err => {
        setState('error');
        const msg = { 1: 'Prístup k polohe bol zamietnutý.',
          2: 'Polohu sa nepodarilo určiť.', 3: 'Časový limit vypršal.' };
        alert(msg[err.code] || 'Chyba geolokácie.');
        setTimeout(() => setState(null), 2000);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  function init(leafletMap) {
    map = leafletMap;

    const LocateCtrl = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd() {
        const wrap = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
        const btn = L.DomUtil.create('a', 'locate-btn', wrap);
        btn.href = '#'; btn.title = 'Moja poloha (1 km okruh)';
        btn.setAttribute('role', 'button');
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
          <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/>
        </svg>`;
        locateBtn = btn;
        L.DomEvent.disableClickPropagation(wrap);
        L.DomEvent.on(btn, 'click', e => { L.DomEvent.preventDefault(e); locate(); });
        return wrap;
      }
    });
    new LocateCtrl().addTo(map);

    document.getElementById('locate-refresh')?.addEventListener('click', () => {
      if (userLat !== null) {
        userLat = null; userLng = null;
        if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
        if (accuracyCircle) { map.removeLayer(accuracyCircle); accuracyCircle = null; }
        setState(null);
      }
      locate();
    });
  }

  return { init, locate };
})();
