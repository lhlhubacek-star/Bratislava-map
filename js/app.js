(() => {
  // ── Map init ──
  const map = L.map('map', {
    center: [CONFIG.lat, CONFIG.lng],
    zoom: CONFIG.zoom,
    zoomControl: true,
  });

  map.zoomControl.setPosition('bottomright');

  // ── Status bar ──
  map.on('mousemove', e => {
    document.getElementById('map-coords').textContent =
      e.latlng.lat.toFixed(4) + ', ' + e.latlng.lng.toFixed(4);
  });
  map.on('zoomend', () => {
    document.getElementById('map-zoom').textContent = 'zoom ' + map.getZoom();
  });

  // ── Click popup: fetch weather at clicked point ──
  map.on('click', async e => {
    const { lat, lng } = e.latlng;
    const popup = L.popup({ maxWidth: 220 })
      .setLatLng(e.latlng)
      .setContent('<div class="popup-loading">Načítavam…</div>')
      .openOn(map);

    try {
      const params = new URLSearchParams({
        latitude: lat.toFixed(4),
        longitude: lng.toFixed(4),
        current: 'temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m,precipitation',
        wind_speed_unit: 'kmh',
        timezone: CONFIG.timezone,
        forecast_days: 1,
      });
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      const data = await res.json();
      const c = data.current;
      const w = wmo(c.weather_code);
      popup.setContent(`
        <div class="popup-title">${w.icon} ${lat.toFixed(3)}° N, ${lng.toFixed(3)}° E</div>
        <div class="popup-row"><span>Počasie</span><strong>${w.sk}</strong></div>
        <div class="popup-row"><span>Teplota</span><strong>${Math.round(c.temperature_2m)} °C</strong></div>
        <div class="popup-row"><span>Pocitová</span><strong>${Math.round(c.apparent_temperature)} °C</strong></div>
        <div class="popup-row"><span>Vlhkosť</span><strong>${c.relative_humidity_2m} %</strong></div>
        <div class="popup-row"><span>Vietor</span><strong>${Math.round(c.wind_speed_10m)} km/h</strong></div>
        <div class="popup-row"><span>Zrážky</span><strong>${c.precipitation} mm</strong></div>
      `);
    } catch {
      popup.setContent('<div class="popup-row">Chyba načítania dát.</div>');
    }
  });

  // ── Clock ──
  function updateClock() {
    const now = new Date();
    document.getElementById('header-clock').textContent =
      now.toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  updateClock();
  setInterval(updateClock, 1000);

  // ── Theme toggle ──
  const root = document.documentElement;
  const sunIcon = document.getElementById('icon-sun');
  const moonIcon = document.getElementById('icon-moon');

  function setTheme(theme) {
    root.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    sunIcon.style.display = theme === 'light' ? 'block' : 'none';
    moonIcon.style.display = theme === 'light' ? 'none' : 'block';
    Weather.drawWindCompass && Weather.drawWindCompass(lastWindDeg);
    // redraw charts on theme change
    if (lastWeatherData) Weather.load(CONFIG.lat, CONFIG.lng);
    if (lastForecastLoaded) Forecast.load(CONFIG.lat, CONFIG.lng);
    if (lastAQLoaded) AirQuality.load(CONFIG.lat, CONFIG.lng);
  }

  let lastWindDeg = 0;
  let lastWeatherData = false;
  let lastForecastLoaded = false;
  let lastAQLoaded = false;

  const savedTheme = localStorage.getItem('theme') || 'dark';
  setTheme(savedTheme);

  document.getElementById('theme-toggle').addEventListener('click', () => {
    setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  // ── Sidebar toggle ──
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    setTimeout(() => map.invalidateSize(), 250);
  });

  // ── Tab switching ──
  let eventsLoaded = false;
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
      // Lazy-load events on first open
      if (btn.dataset.tab === 'events' && !eventsLoaded) {
        eventsLoaded = true;
        Events.load();
      }
    });
  });

  // ── Init all modules ──
  Layers.init(map);
  Radar.init(map);
  Pois.init(map);
  Geolocation.init(map);
  Events.init();

  Weather.load(CONFIG.lat, CONFIG.lng).then(() => { lastWeatherData = true; });
  AirQuality.load(CONFIG.lat, CONFIG.lng).then(() => { lastAQLoaded = true; });
  Forecast.load(CONFIG.lat, CONFIG.lng).then(() => { lastForecastLoaded = true; });

  // Refresh data every 10 minutes
  setInterval(() => {
    Weather.load(CONFIG.lat, CONFIG.lng);
    AirQuality.load(CONFIG.lat, CONFIG.lng);
    Forecast.load(CONFIG.lat, CONFIG.lng);
  }, 10 * 60 * 1000);
})();
