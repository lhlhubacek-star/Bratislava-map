const Layers = (() => {
  // Keyless basemaps. CARTO now requires an API key, so the light/dark
  // options use Esri's gray canvas (base + label overlay). Keys are kept
  // as 'carto-*' so saved preferences and the HTML radios still match.
  const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const esriAttr = 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';
  const TILES = {
    'carto-light': {
      layers: [
        ESRI + 'Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        ESRI + 'Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      ],
      attr: esriAttr, maxNativeZoom: 16, maxZoom: 19,
    },
    'carto-dark': {
      layers: [
        ESRI + 'Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        ESRI + 'Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      ],
      attr: esriAttr, maxNativeZoom: 16, maxZoom: 19,
    },
    'osm': {
      layers: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxNativeZoom: 19, maxZoom: 19,
    },
    'satellite': {
      layers: [
        ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      attr: 'Tiles &copy; Esri',
      maxNativeZoom: 19, maxZoom: 19,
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
    currentBase = L.layerGroup(cfg.layers.map((url, i) => L.tileLayer(url, {
      attribution: i === 0 ? cfg.attr : '',
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: cfg.maxZoom,
    })));
    currentBase.addTo(map);
    // send labels back first, then the base, so the base ends up bottom-most
    currentBase.getLayers().slice().reverse().forEach(l => l.bringToBack());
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
