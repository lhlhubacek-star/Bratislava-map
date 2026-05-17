const Pois = (() => {
  const BBOX = '48.05,16.97,48.25,17.25';
  const OVERPASS = 'https://overpass-api.de/api/interpreter';
  const MAX_RESULTS = 350;

  let map = null;
  const cache = {};
  const layers = {};

  const CATS = {
    museums: {
      g: 'Kultúra', label: 'Múzeá & galérie', e: '🏛', c: '#7c3aed',
      t: [['amenity','museum'],['tourism','gallery'],['amenity','arts_centre']],
    },
    theatres: {
      g: 'Kultúra', label: 'Divadlá & kiná', e: '🎭', c: '#c026d3',
      t: [['amenity','theatre'],['amenity','cinema'],['amenity','concert_hall']],
    },
    monuments: {
      g: 'Kultúra', label: 'Pamiatky & atrakcie', e: '🏰', c: '#ea580c',
      t: [['historic','monument'],['historic','castle'],['historic','memorial'],
          ['historic','ruins'],['tourism','attraction'],['historic','archaeological_site']],
    },
    parks: {
      g: 'Príroda', label: 'Parky & záhrady', e: '🌿', c: '#16a34a',
      t: [['leisure','park'],['leisure','garden']],
    },
    nature: {
      g: 'Príroda', label: 'Prírodné rezervácie', e: '🌲', c: '#15803d',
      t: [['leisure','nature_reserve'],['boundary','protected_area']],
    },
    viewpoints: {
      g: 'Príroda', label: 'Výhľady & fontány', e: '🔭', c: '#0891b2',
      t: [['tourism','viewpoint'],['amenity','fountain']],
    },
    restaurants: {
      g: 'Gastro', label: 'Reštaurácie', e: '🍽', c: '#dc2626',
      t: [['amenity','restaurant']],
    },
    cafes: {
      g: 'Gastro', label: 'Kaviarne', e: '☕', c: '#92400e',
      t: [['amenity','cafe']],
    },
    bars: {
      g: 'Gastro', label: 'Bary & puby', e: '🍺', c: '#b45309',
      t: [['amenity','bar'],['amenity','pub']],
    },
    bikesharing: {
      g: 'Mobilita', label: 'Bike sharing', e: '🚲', c: '#0284c7',
      t: [['amenity','bicycle_rental'],['amenity','bicycle_parking']],
    },
    charging: {
      g: 'Mobilita', label: 'Nabíjačky EV', e: '⚡', c: '#4f46e5',
      t: [['amenity','charging_station']],
    },
    health: {
      g: 'Zdravie', label: 'Nemocnice & kliniky', e: '🏥', c: '#e11d48',
      t: [['amenity','hospital'],['amenity','clinic'],['amenity','doctors']],
    },
    pharmacies: {
      g: 'Zdravie', label: 'Lekárne', e: '💊', c: '#059669',
      t: [['amenity','pharmacy']],
    },
  };

  function buildQuery(tagSets) {
    const parts = tagSets.map(([k, v]) =>
      `node["${k}"="${v}"](${BBOX});way["${k}"="${v}"](${BBOX});`
    ).join('');
    return `[out:json][timeout:20];(${parts});out center tags;`;
  }

  function makeIcon(cat) {
    return L.divIcon({
      className: '',
      html: `<div class="poi-pin" style="background:${cat.c}">${cat.e}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -16],
    });
  }

  function safeHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function makePopup(tags, catLabel) {
    const name = tags.name || tags['name:sk'] || tags['name:en'] || 'Bez názvu';
    const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
    const cuisine = tags.cuisine ? tags.cuisine.replace(/_/g, ' ') : null;
    const website = tags.website || tags['contact:website'] || null;
    const phone = tags.phone || tags['contact:phone'] || null;
    const oh = tags.opening_hours || null;
    const fee = tags.fee === 'yes' ? 'platený vstup' : tags.fee === 'no' ? 'voľný vstup' : null;

    let h = `<div class="popup-title">${safeHtml(name)}</div>`;
    h += `<div class="popup-row"><span>Typ</span><strong>${safeHtml(catLabel)}</strong></div>`;
    if (cuisine) h += `<div class="popup-row"><span>Kuchyňa</span><strong>${safeHtml(cuisine)}</strong></div>`;
    if (fee) h += `<div class="popup-row"><span>Vstup</span><strong>${fee}</strong></div>`;
    if (street) h += `<div class="popup-row"><span>Adresa</span><strong>${safeHtml(street)}</strong></div>`;
    if (oh) h += `<div class="popup-row"><span>Otváracie hodiny</span><strong>${safeHtml(oh)}</strong></div>`;
    if (phone) h += `<div class="popup-row"><span>Tel.</span><strong>${safeHtml(phone)}</strong></div>`;
    if (website) {
      const url = website.startsWith('http') ? website : 'https://' + website;
      h += `<div class="popup-row"><a class="popup-link" href="${safeHtml(url)}" target="_blank" rel="noopener noreferrer">🌐 Webstránka</a></div>`;
    }
    if (tags.wheelchair === 'yes') h += `<div class="popup-row"><span>♿ Bezbariérový prístup</span></div>`;
    if (tags.outdoor_seating === 'yes') h += `<div class="popup-row"><span>🪑 Vonkajšie sedenie</span></div>`;
    return h;
  }

  async function loadCategory(key) {
    const cat = CATS[key];
    const badge = document.getElementById(`poi-n-${key}`);

    // Mark as loading
    const toggle = document.getElementById(`lyr-poi-${key}`);
    if (toggle) toggle.disabled = true;
    if (badge) badge.textContent = '⏳';

    try {
      if (!cache[key]) {
        const query = buildQuery(cat.t);
        const res = await fetch(OVERPASS, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(query),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        cache[key] = (data.elements || []).slice(0, MAX_RESULTS);
      }

      const icon = makeIcon(cat);
      const group = L.markerClusterGroup
        ? L.markerClusterGroup({ maxClusterRadius: 50, disableClusteringAtZoom: 16, chunkedLoading: true })
        : L.layerGroup();

      let n = 0;
      for (const el of cache[key]) {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        if (!lat || !lon) continue;
        L.marker([lat, lon], { icon })
          .bindPopup(makePopup(el.tags || {}, cat.label), { maxWidth: 240 })
          .addTo(group);
        n++;
      }

      layers[key] = group;
      group.addTo(map);
      if (badge) badge.textContent = n + ' miest';
    } catch (e) {
      console.error('POI error', key, e);
      if (badge) badge.textContent = 'chyba';
      if (toggle) toggle.checked = false;
    } finally {
      if (toggle) toggle.disabled = false;
    }
  }

  function toggle(key, on) {
    if (on) {
      if (layers[key]) layers[key].addTo(map);
      else loadCategory(key);
    } else {
      if (layers[key]) map.removeLayer(layers[key]);
    }
  }

  function init(leafletMap) {
    map = leafletMap;
    Object.keys(CATS).forEach(key => {
      const el = document.getElementById(`lyr-poi-${key}`);
      if (el) el.addEventListener('change', e => toggle(key, e.target.checked));
    });
  }

  return { init };
})();
