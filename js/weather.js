const Weather = (() => {
  let hourlyData = null;
  let lastData = null;

  function buildUrl(lat, lng) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lng,
      current: [
        'temperature_2m','relative_humidity_2m','apparent_temperature',
        'precipitation','weather_code','cloud_cover',
        'wind_speed_10m','wind_direction_10m','wind_gusts_10m',
        'surface_pressure','visibility'
      ].join(','),
      hourly: 'temperature_2m,wind_speed_10m,precipitation,precipitation_probability,weather_code',
      wind_speed_unit: 'kmh',
      timezone: CONFIG.timezone,
      forecast_days: 1,
    });
    return `https://api.open-meteo.com/v1/forecast?${params}`;
  }

  async function fetch_(lat, lng) {
    const res = await fetch(buildUrl(lat, lng));
    if (!res.ok) throw new Error('Weather fetch failed');
    return res.json();
  }

  function drawWindCompass(deg) {
    const canvas = document.getElementById('wind-compass');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cx = 40, cy = 40, r = 36;
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const bg = isDark ? '#1e2438' : '#f8fafc';
    const fg = isDark ? '#e2e8f4' : '#1a202c';
    const muted = isDark ? '#8892a4' : '#64748b';
    const accent = '#4f8ef7';

    ctx.clearRect(0, 0, 80, 80);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1;
    ctx.stroke();

    ['S','V','J','Z'].forEach((d, i) => {
      const a = i * Math.PI / 2 - Math.PI / 2;
      const tx = cx + (r - 8) * Math.cos(a);
      const ty = cy + (r - 8) * Math.sin(a) + 4;
      ctx.fillStyle = muted;
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d, tx, ty);
    });

    const rad = (deg - 90) * Math.PI / 180;
    const len = r - 12;
    ctx.beginPath();
    ctx.moveTo(cx + len * Math.cos(rad), cy + len * Math.sin(rad));
    ctx.lineTo(cx - 8 * Math.cos(rad), cy - 8 * Math.sin(rad));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }

  function render(data, lat, lng) {
    const c = data.current;
    const w = wmo(c.weather_code);

    document.getElementById('w-icon-big').textContent = w.icon;
    document.getElementById('w-temp').textContent = Math.round(c.temperature_2m);
    document.getElementById('w-desc').textContent = w.sk;
    document.getElementById('w-feels').textContent = Math.round(c.apparent_temperature);
    document.getElementById('w-humidity').textContent = c.relative_humidity_2m + '%';
    document.getElementById('w-wind').textContent = Math.round(c.wind_speed_10m);
    document.getElementById('w-pressure').textContent = Math.round(c.surface_pressure);
    document.getElementById('w-cloud').textContent = c.cloud_cover + '%';
    document.getElementById('w-precip').textContent = c.precipitation.toFixed(1);
    document.getElementById('w-visibility').textContent = visibilityLabel(c.visibility);
    document.getElementById('w-wind-dir').textContent = windDir(c.wind_direction_10m);
    document.getElementById('w-wind-spd').textContent = Math.round(c.wind_speed_10m);
    document.getElementById('w-wind-gust').textContent = Math.round(c.wind_gusts_10m);

    const now = new Date();
    document.getElementById('weather-updated').textContent =
      `Aktualizované ${now.getHours()}:${String(now.getMinutes()).padStart(2,'0')}`;

    document.getElementById('hdr-icon').textContent = w.icon;
    document.getElementById('hdr-temp').textContent = Math.round(c.temperature_2m) + '°C';
    document.getElementById('hdr-desc').textContent = w.sk;

    drawWindCompass(c.wind_direction_10m);

    hourlyData = data.hourly;
    renderHourlyChart(data.hourly);
  }

  function renderHourlyChart(hourly) {
    const now = new Date();
    const times = hourly.time;
    const temps = hourly.temperature_2m;

    const startIdx = Math.max(0, times.findIndex(t => new Date(t) >= now));
    const end = Math.min(startIdx + 12, times.length);
    const labels = times.slice(startIdx, end).map(t =>
      new Date(t).getHours() + ':00'
    );
    const vals = temps.slice(startIdx, end);

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const gridColor = isDark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)';
    const tickColor = isDark ? '#8892a4' : '#64748b';

    const ctx = document.getElementById('chart-hourly-temp');
    if (!ctx) return;
    if (ctx._chart) ctx._chart.destroy();

    ctx._chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data: vals,
          borderColor: '#4f8ef7',
          backgroundColor: 'rgba(79,142,247,.15)',
          fill: true,
          tension: 0.4,
          pointRadius: 2,
          borderWidth: 2,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 9 } }, grid: { color: gridColor } },
          y: {
            ticks: { color: tickColor, font: { size: 9 }, callback: v => v + '°' },
            grid: { color: gridColor },
          }
        }
      }
    });
  }

  async function load(lat, lng) {
    try {
      const data = await fetch_(lat, lng);
      lastData = data;
      render(data, lat, lng);
      return data;
    } catch (e) {
      document.getElementById('hdr-desc').textContent = 'Chyba načítania';
      console.error('Weather error:', e);
    }
  }

  function rerender() {
    if (lastData) render(lastData);
  }

  return { load, rerender, drawWindCompass };
})();
