const Forecast = (() => {
  let lastData = null;

  function buildUrl(lat, lng) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lng,
      hourly: 'temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset',
      wind_speed_unit: 'kmh',
      timezone: CONFIG.timezone,
      forecast_days: 7,
    });
    return `https://api.open-meteo.com/v1/forecast?${params}`;
  }

  function renderDaily(daily) {
    const el = document.getElementById('daily-list');
    if (!el) return;
    el.innerHTML = '';
    daily.time.forEach((t, i) => {
      const d = new Date(t + 'T00:00');
      const w = wmo(daily.weather_code[i]);
      const dow = i === 0 ? 'Dnes' : (i === 1 ? 'Zajtra' : DOW_SK[d.getDay()]);
      const row = document.createElement('div');
      row.className = 'daily-row';
      row.innerHTML = `
        <span class="daily-dow">${dow}</span>
        <span class="daily-icon">${w.icon}</span>
        <span class="daily-desc">${w.sk}</span>
        <span class="daily-tmax">${Math.round(daily.temperature_2m_max[i])}°</span>
        <span class="daily-tmin">${Math.round(daily.temperature_2m_min[i])}°</span>
      `;
      el.appendChild(row);
    });
  }

  function makeChart(id, type, labels, datasets, yFormat) {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const gridColor = isDark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)';
    const tickColor = isDark ? '#8892a4' : '#64748b';
    const ctx = document.getElementById(id);
    if (!ctx) return;
    if (ctx._chart) ctx._chart.destroy();
    ctx._chart = new Chart(ctx, {
      type,
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: datasets.length > 1, labels: { color: tickColor, font: { size: 9 }, boxWidth: 10 } } },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 9 }, maxTicksLimit: 12 }, grid: { color: gridColor } },
          y: { ticks: { color: tickColor, font: { size: 9 }, callback: yFormat }, grid: { color: gridColor } }
        }
      }
    });
  }

  function renderHourlyCharts(hourly) {
    const now = new Date();
    const times = hourly.time;
    const si = Math.max(0, times.findIndex(t => new Date(t) >= now));
    const end = Math.min(si + 48, times.length);

    const labels = times.slice(si, end).map(t => {
      const h = new Date(t).getHours();
      return h % 6 === 0 ? new Date(t).toLocaleDateString('sk-SK', { weekday:'short' }) + ' ' + h + 'h' : (h % 3 === 0 ? h + 'h' : '');
    });

    makeChart('chart-temp-48', 'line', labels, [
      {
        label: 'Teplota °C',
        data: hourly.temperature_2m.slice(si, end),
        borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,.12)',
        fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2,
      }
    ], v => v + '°');

    makeChart('chart-precip-48', 'bar', labels, [
      {
        label: 'Zrážky mm',
        data: hourly.precipitation.slice(si, end),
        backgroundColor: 'rgba(79,142,247,.7)',
        borderRadius: 1, borderWidth: 0,
      }
    ], v => v + ' mm');

    makeChart('chart-precip-prob', 'line', labels, [
      {
        label: 'Pravdep. zrážok %',
        data: hourly.precipitation_probability.slice(si, end),
        borderColor: '#a78bfa', backgroundColor: 'rgba(167,139,250,.12)',
        fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2,
      }
    ], v => v + '%');
  }

  async function load(lat, lng) {
    try {
      const res = await fetch(buildUrl(lat, lng));
      if (!res.ok) throw new Error('Forecast fetch failed');
      const data = await res.json();
      lastData = data;
      renderDaily(data.daily);
      renderHourlyCharts(data.hourly);
      return data;
    } catch (e) {
      console.error('Forecast error:', e);
    }
  }

  function rerender() {
    if (lastData) {
      renderDaily(lastData.daily);
      renderHourlyCharts(lastData.hourly);
    }
  }

  return { load, rerender };
})();
