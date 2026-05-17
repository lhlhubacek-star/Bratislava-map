const CONFIG = {
  lat: 48.1486,
  lng: 17.1077,
  zoom: 13,
  city: 'Bratislava',
  timezone: 'Europe/Bratislava',
};

const WMO = {
  0:  { sk: 'Jasno',                icon: '☀️' },
  1:  { sk: 'Prevžane jasno',       icon: '🌤️' },
  2:  { sk: 'Čiastočné zamračené',  icon: '⛅' },
  3:  { sk: 'Zamračené',            icon: '☁️' },
  45: { sk: 'Hmla',                 icon: '🌫️' },
  48: { sk: 'Hmla s náledm',       icon: '🌫️' },
  51: { sk: 'Slabé mrholenie',      icon: '🌦️' },
  53: { sk: 'Mrholenie',            icon: '🌦️' },
  55: { sk: 'Husté mrholenie',      icon: '🌧️' },
  56: { sk: 'Ľadové mrholenie',     icon: '🌧️' },
  57: { sk: 'Silné ľad. mrholenie', icon: '🌧️' },
  61: { sk: 'Slabý dážď',           icon: '🌧️' },
  63: { sk: 'Dážď',                 icon: '🌧️' },
  65: { sk: 'Silný dážď',           icon: '🌧️' },
  66: { sk: 'Ľadový dážď',          icon: '🌧️' },
  67: { sk: 'Silný ľad. dážď',      icon: '🌧️' },
  71: { sk: 'Slabé sneženie',       icon: '🌨️' },
  73: { sk: 'Sneženie',             icon: '❄️' },
  75: { sk: 'Husté sneženie',       icon: '❄️' },
  77: { sk: 'Snehové zrná',         icon: '🌨️' },
  80: { sk: 'Slabé preháňky',       icon: '🌦️' },
  81: { sk: 'Preháňky',             icon: '🌧️' },
  82: { sk: 'Silné preháňky',       icon: '⛈️' },
  85: { sk: 'Slabé snehové preháňky', icon: '🌨️' },
  86: { sk: 'Snehové preháňky',     icon: '🌨️' },
  95: { sk: 'Búrka',                icon: '⛈️' },
  96: { sk: 'Búrka s krupobitím',   icon: '⛈️' },
  99: { sk: 'Silná búrka',           icon: '⛈️' },
};

function wmo(code) {
  return WMO[code] || { sk: `Kód ${code}`, icon: '🌡️' };
}

const AQI_INFO = [
  null,
  { label: 'Veľmi dobrá', color: '#50f0e6', advice: 'Kvalita ovzdušia je výborná. Ideálne podmienky pre vonkajšie aktivity.' },
  { label: 'Dobrá',       color: '#50ccaa', advice: 'Kvalita ovzdušia je dobrá. Vonkajšie aktivity sú bez obmedzene.' },
  { label: 'Mierna',      color: '#f0e641', advice: 'Citliví jedinci by mali obmedziť dlhodobú fyzickú námahu vonku.' },
  { label: 'Zlá',         color: '#ff5050', advice: 'Odporúčame obmedziť vonkajšie aktivity, najmä pre citlivé skupiny.' },
  { label: 'Veľmi zlá',   color: '#960032', advice: 'Vyhýbajte sa vonkajším aktivitám. Zvážte použitie rúška pri pobyte vonku.' },
];

function aqiInfo(index) {
  const i = Math.max(1, Math.min(5, Math.round(index)));
  return AQI_INFO[i] || AQI_INFO[1];
}

const WIND_DIRS = ['S','SSV','SV','VSV','V','VJV','JV','JJV','J','JJZ','JZ','ZJZ','Z','ZSZ','SZ','SSZ'];
function windDir(deg) {
  return WIND_DIRS[Math.round((deg % 360) / 22.5) % 16];
}

function visibilityLabel(m) {
  if (m >= 10000) return '>10 km';
  if (m >= 1000) return (m / 1000).toFixed(1) + ' km';
  return m + ' m';
}

const DOW_SK = ['Ned','Pon','Uto','Str','Štv','Pia','Sob'];
