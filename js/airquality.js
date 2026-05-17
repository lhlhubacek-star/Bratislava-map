const AirQuality = (() => {
  function buildUrl(lat, lng) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lng,
      current: [
        'pm10','pm2_5','carbon_monoxide','nitrogen_dioxide',
        'sulphur_dioxide','ozone','european_aqi','dust','uv_index'
      ].join(','),
      hourly: 'pm10,pm2_5,european_aqi',
      timezone: CONFIG.timezone,
      forecast_days: 1,
    });
    return `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`;
  }

  function setBar(id, value, max) {
    const el = document.getElementById(id);
    if (!el) return;
    const pct = Math.min(100, (value / max) * 100);
    el.style.width = pct + '%';
  }

  const AQI_CIRCUMFERENCE = 2 * Math.PI * 50;

  function renderRing(aqiIndex) {
    const info = aqiInfo(aqiIndex);
    const ring = document.getElementById('aqi-ring-fill');
    if (ring) {
      const offset = AQI_CIRCUMFERENCE * (1 - (aqiIndex - 1) / 4);
      ring.style.strokeDashoffset = offset;
      ring.style.stroke = info.color;
    }
    document.getElementById('aqi-num').textContent = Math.round(aqiIndex);
    document.getElementById('aqi-cat').textContent = info.label;
    document.getElementById('aqi-advice').textContent = info.advice;
  }

  function render(data) {
    const c = data.current;

    renderRing(c.european_aqi || 1);

    const pm25 = c.pm2_5 ?? 0;
    const pm10 = c.pm10 ?? 0;
    const no2  = c.nitrogen_dioxide ?? 0;
    const o3   = c.ozone ?? 0;
    const so2  = c.sulphur_dioxide ?? 0;
    const co   = (c.carbon_monoxide ?? 0);

    document.getElementById('val-pm25').textContent = pm25.toFixed(1);
    document.getElementById('val-pm10').textContent = pm10.toFixed(1);
    document.getElementById('val-no2').textContent  = no2.toFixed(1);
    document.getElementById('val-o3').textContent   = o3.toFixed(1);
    document.getElementById('val-so2').textContent  = so2.toFixed(1);
    document.getElementById('val-co').textContent   = (co / 1000).toFixed(2);

    // WHO guidelines as 100% reference
    setBar('bar-pm25', pm25, 25);
    setBar('bar-pm10', pm10, 50);
    setBar('bar-no2',  no2,  200);
    setBar('bar-o3',   o3,   180);
    setBar('bar-so2',  so2,  500);
    setBar('bar-co',   co,   10000);

    renderAqiChart(data.hourly);
  }

  function renderAqiChart(hourly) {
    const now = new Date();
    const times = hourly.time;
    const vals  = hourly.european_aqi;

    const startIdx = Math.max(0, times.findIndex(t => new Date(t) >= now) - 12);
    const end = Math.min(startIdx + 24, times.length);
    const labels = times.slice(startIdx, end).map(t => {
      const h = new Date(t).getHours();
      return h % 3 === 0 ? h + ':00' : '';
    });
    const data = vals.slice(startIdx, end);

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const gridColor = isDark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)';
    const tickColor = isDark ? '#8892a4' : '#64748b';

    const bgColors = data.map(v => {
      if (!v) return '#50f0e6';
      if (v <= 1) return '#50f0e6';
      if (v <= 2) return '#50ccaa';
      if (v <= 3) return '#f0e641';
      if (v <= 4) return '#ff5050';
      return '#960032';
    });

    const ctx = document.getElementById('chart-aqi');
    if (!ctx) return;
    if (ctx._chart) ctx._chart.destroy();

    ctx._chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: bgColors,
          borderRadius: 2,
          borderWidth: 0,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 9 } }, grid: { display: false } },
          y: {
            min: 0, max: 5,
            ticks: { color: tickColor, font: { size: 9 }, stepSize: 1 },
            grid: { color: gridColor },
          }
        }
      }
    });
  }

  async function load(lat, lng) {
    try {
      const res = await fetch(buildUrl(lat, lng));
      if (!res.ok) throw new Error('AQ fetch failed');
      const data = await res.json();
      render(data);
      return data;
    } catch (e) {
      document.getElementById('aqi-advice').textContent = 'Dáta o ovzduší nie sú dostupné.';
      console.error('AQ error:', e);
    }
  }

  return { load };
})();
