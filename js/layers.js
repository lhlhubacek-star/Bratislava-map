const Layers = (() => {
  const TILES = {
    'carto-light': {
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors &copy; <a href="https://carto.com">CARTO</a>',
      maxZoom: 20,
    },
    'carto-dark': {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      attr: '&copy; OSM contributors &copy; CARTO',
      maxZoom: 20,
    },
    'osm': {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    },
    'satellite': {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attr: 'Tiles &copy; Esri',
      maxZoom: 19,
    },
  };

  let currentBase = null;
  let map = null;
  let trafficLayer = null;
  let incidentsLayer = null;
  let bikewaysLayer = null;
  let tomtomKey = localStorage.getItem('tomtom_key') || '';

  function buildTomTomLayer(type) {
    if (!tomtomKey) return null;
    const urls = {
      traffic: `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${tomtomKey}`,
      incidents: `https://api.tomtom.com/traffic/map/4/tile/incidents/s3/{z}/{x}/{y}.png?key=${tomtomKey}`,
    };
    return L.tileLayer(urls[type], {
      maxZoom: 22, tileSize: 256, opacity: 0.85,
      attribution: '&copy; <a href="https://www.tomtom.com">TomTom</a>',
    });
  }

  function setBase(key) {
    if (currentBase) map.removeLayer(currentBase);
    const cfg = TILES[key] || TILES['carto-light'];
    currentBase = L.tileLayer(cfg.url, { attribution: cfg.attr, maxZoom: cfg.maxZoom });
    currentBase.addTo(map);
    currentBase.bringToBack();
  }

  function addBikeways() {
    if (bikewaysLayer) { map.removeLayer(bikewaysLayer); bikewaysLayer = null; return; }
    bikewaysLayer = L.tileLayer(
      'https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png',
      { maxZoom: 19, opacity: 0.7, attribution: '&copy; <a href="https://cycling.waymarkedtrails.org">Waymarked Trails</a>' }
    );
    bikewaysLayer.addTo(map);
  }

  function showTrafficLayers(showFlow, showIncidents) {
    if (trafficLayer) { map.removeLayer(trafficLayer); trafficLayer = null; }
    if (incidentsLayer) { map.removeLayer(incidentsLayer); incidentsLayer = null; }

    const noKey = document.getElementById('tomtom-key').value.trim() === '' && !tomtomKey;
    if (noKey) {
      alert('Pre dopravnú vrstvu zadajte TomTom API kľúč v záložke Vrstvy.');
      document.getElementById('lyr-traffic').checked = false;
      document.getElementById('lyr-incidents').checked = false;
      return;
    }

    if (showFlow) {
      trafficLayer = buildTomTomLayer('traffic');
      if (trafficLayer) trafficLayer.addTo(map);
    }
    if (showIncidents) {
      incidentsLayer = buildTomTomLayer('incidents');
      if (incidentsLayer) incidentsLayer.addTo(map);
    }
  }

  function init(leafletMap) {
    map = leafletMap;

    if (tomtomKey) document.getElementById('tomtom-key').value = tomtomKey;

    const savedBase = TILES[localStorage.getItem('base_layer')] ? localStorage.getItem('base_layer') : 'carto-light';
    setBase(savedBase);
    document.querySelectorAll('.base-opt').forEach(o => {
      o.classList.toggle('active', o.dataset.val === savedBase);
    });
    const savedRadio = document.querySelector(`input[name="base"][value="${savedBase}"]`);
    if (savedRadio) savedRadio.checked = true;

    document.querySelectorAll('input[name="base"]').forEach(radio => {
      radio.addEventListener('change', e => {
        setBase(e.target.value);
        localStorage.setItem('base_layer', e.target.value);
        document.querySelectorAll('.base-opt').forEach(o => {
          o.classList.toggle('active', o.dataset.val === e.target.value);
        });
      });
    });

    document.getElementById('lyr-traffic').addEventListener('change', e => {
      showTrafficLayers(e.target.checked, document.getElementById('lyr-incidents').checked);
    });

    document.getElementById('lyr-incidents').addEventListener('change', e => {
      showTrafficLayers(document.getElementById('lyr-traffic').checked, e.target.checked);
    });

    document.getElementById('lyr-bikeways').addEventListener('change', () => addBikeways());

    document.getElementById('tomtom-save').addEventListener('click', () => {
      tomtomKey = document.getElementById('tomtom-key').value.trim();
      localStorage.setItem('tomtom_key', tomtomKey);
      alert(tomtomKey ? 'API kľúč uložený. Teraz zapnite dopravnú vrstvu.' : 'API kľúč bol vymazaný.');
    });
  }

  return { init };
})();
