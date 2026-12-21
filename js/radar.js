const Radar = (() => {
  const API_URL = 'https://api.rainviewer.com/public/weather-maps.json';
  let radarFrames = [];
  let satelliteFrames = [];
  let currentFrame = 0;
  let playing = false;
  let playInterval = null;
  let radarLayers = [];
  let satelliteLayers = [];
  let map = null;
  let radarEnabled = true;
  let satelliteEnabled = false;
  let currentOpacity = 0.7;

  // RainViewer's free API serves radar tiles only up to zoom 7 and only the
  // "Universal Blue" scheme (2); higher zooms return a "Zoom Level Not
  // Supported" image. maxNativeZoom 8 + zoomOffset -1 caps requests at z7
  // and Leaflet upscales those tiles when the map is zoomed in further.
  function tileUrl(path, colorScheme = 2) {
    return `https://tilecache.rainviewer.com${path}/512/{z}/{x}/{y}/${colorScheme}/1_1.png`;
  }

  async function fetchFrames() {
    const res = await fetch(API_URL);
    const data = await res.json();
    radarFrames = data.radar?.past || [];
    satelliteFrames = data.satellite?.infrared || [];
    return data;
  }

  function buildLayers(frames) {
    return frames.map(f => L.tileLayer(tileUrl(f.path), {
      opacity: 0,
      tileSize: 512,
      zoomOffset: -1,
      maxNativeZoom: 8,
      attribution: 'RainViewer',
    }));
  }

  function showFrame(index, layers, opacity) {
    layers.forEach((l, i) => l.setOpacity(i === index ? opacity : 0));
  }

  function updateTimeLabel() {
    const el = document.getElementById('radar-time');
    if (!el) return;
    if (radarFrames[currentFrame]) {
      const ts = radarFrames[currentFrame].time * 1000;
      const d = new Date(ts);
      el.textContent = d.toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
    }
  }

  function step(delta) {
    if (!radarFrames.length) return;
    currentFrame = (currentFrame + delta + radarFrames.length) % radarFrames.length;
    if (radarEnabled && radarLayers.length) {
      showFrame(currentFrame, radarLayers, currentOpacity);
    }
    updateTimeLabel();
  }

  function play() {
    playing = true;
    document.getElementById('radar-play').textContent = '⏸';
    playInterval = setInterval(() => step(1), 600);
  }

  function pause() {
    playing = false;
    document.getElementById('radar-play').textContent = '▶';
    clearInterval(playInterval);
  }

  function togglePlay() {
    playing ? pause() : play();
  }

  function setRadarVisible(visible) {
    radarEnabled = visible;
    radarLayers.forEach(l => l.setOpacity(0));
    if (visible && radarLayers.length) {
      showFrame(currentFrame, radarLayers, currentOpacity);
      if (!playing) play();
    } else {
      pause();
    }
    const controls = document.getElementById('radar-controls');
    if (controls) controls.style.display = visible ? 'flex' : 'none';
  }

  function setSatelliteVisible(visible) {
    satelliteEnabled = visible;
    satelliteLayers.forEach(l => l.setOpacity(0));
    if (visible && satelliteLayers.length) {
      const lastIdx = satelliteLayers.length - 1;
      satelliteLayers[lastIdx].setOpacity(currentOpacity);
    }
  }

  async function init(leafletMap) {
    map = leafletMap;
    try {
      await fetchFrames();

      if (!satelliteFrames.length) {
        const sat = document.getElementById('lyr-satellite-ir');
        if (sat) {
          sat.disabled = true;
          const src = sat.closest('.layer-row')?.querySelector('.layer-src');
          if (src) src.textContent = 'RainViewer – momentálne nedostupné';
        }
      }

      radarLayers = buildLayers(radarFrames);
      satelliteLayers = buildLayers(satelliteFrames);

      radarLayers.forEach(l => l.addTo(map));
      satelliteLayers.forEach(l => l.addTo(map));

      currentFrame = Math.max(0, radarFrames.length - 1);
      showFrame(currentFrame, radarLayers, currentOpacity);
      updateTimeLabel();
      play();

      // Controls
      document.getElementById('radar-prev').addEventListener('click', () => { pause(); step(-1); });
      document.getElementById('radar-next').addEventListener('click', () => { pause(); step(1); });
      document.getElementById('radar-play').addEventListener('click', togglePlay);
      document.getElementById('radar-opacity').addEventListener('input', e => {
        currentOpacity = parseInt(e.target.value) / 10;
        if (radarEnabled) showFrame(currentFrame, radarLayers, currentOpacity);
        if (satelliteEnabled) {
          const lastIdx = satelliteLayers.length - 1;
          if (lastIdx >= 0) satelliteLayers[lastIdx].setOpacity(currentOpacity);
        }
      });

      document.getElementById('lyr-radar').addEventListener('change', e => {
        setRadarVisible(e.target.checked);
      });

      document.getElementById('lyr-satellite-ir').addEventListener('change', e => {
        setSatelliteVisible(e.target.checked);
      });

      // Pause animation while the tab is hidden (saves battery on mobile)
      let resumeOnVisible = false;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (playing) { pause(); resumeOnVisible = true; }
        } else if (resumeOnVisible && radarEnabled) {
          resumeOnVisible = false;
          play();
        }
      });

    } catch (e) {
      console.error('Radar init error:', e);
      document.getElementById('radar-time').textContent = 'Nedostupné';
    }
  }

  return { init, setRadarVisible, setSatelliteVisible };
})();
