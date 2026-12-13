
const STORAGE_KEY = "recentOpenMeteoCities";
const MAX_RECENT = 5;

const formEl = document.getElementById("search-form");
const inputEl = document.getElementById("city-input");
const searchBtnEl = document.getElementById("search-btn");
const locationBtnEl = document.getElementById("location-btn");

const recentSectionEl = document.getElementById("recent-section");
const recentListEl = document.getElementById("recent-list");
const clearRecentBtnEl = document.getElementById("clear-recent-btn");

const errorEl = document.getElementById("error-box");
const loadingEl = document.getElementById("loading-box");
const cardEl = document.getElementById("weather-card");

const cityNameEl = document.getElementById("city-name");
const weatherDescEl = document.getElementById("weather-desc");
const weatherEmojiEl = document.getElementById("weather-emoji");
const tempEl = document.getElementById("temperature");
const humidityEl = document.getElementById("humidity");
const windEl = document.getElementById("wind-speed");
const forecastListEl = document.getElementById("forecast-list");

// Map WMO weather codes to description and icon emoji
function getWeatherMeta(code) {
  if (code === 0) return { label: "Clear Sky", emoji: "☀️" };
  if ([1, 2].includes(code)) return { label: "Partly Cloudy", emoji: "⛅" };
  if (code === 3) return { label: "Overcast", emoji: "☁️" };
  if ([45, 48].includes(code)) return { label: "Fog / Mist", emoji: "🌫️" };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: "Drizzle", emoji: "🌦️" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: "Rain", emoji: "🌧️" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "Snow", emoji: "❄️" };
  if ([95, 96, 99].includes(code)) return { label: "Thunderstorm", emoji: "⛈️" };
  return { label: "Weather Update", emoji: "🌡️" };
}

function formatDayName(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("en-US", { weekday: "short" });
}

function validateCityInput(rawCity) {
  const trimmed = rawCity.trim();
  if (!trimmed) {
    return { valid: false, message: "Please enter a city name." };
  }
  const validPattern = /^[a-zA-Z\s.,-]+$/;
  if (!validPattern.test(trimmed)) {
    return { valid: false, message: "Please enter a valid city name using English letters." };
  }
  return { valid: true, value: trimmed };
}

// Step 1: Open-Meteo Geocoding API (no API key needed)
async function getCityCoordinates(city) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const response = await fetch(geoUrl);
  if (!response.ok) {
    throw new Error("Failed to search city location.");
  }

  const data = await response.json();
  if (!data.results || data.results.length === 0) {
    throw new Error(`City "${city}" not found. Please check the spelling.`);
  }

  const place = data.results[0];
  return {
    lat: place.latitude,
    lon: place.longitude,
    name: place.name,
    admin1: place.admin1 || "",
    country: place.country || ""
  };
}

// Step 2: Open-Meteo Forecast API (Current + 7-Day Daily)
async function fetchWeatherAndForecast(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
    `&forecast_days=7&timezone=auto`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Failed to fetch weather data from Open-Meteo.");
  }
  return response.json();
}

function renderSevenDayForecast(daily) {
  if (!daily || !Array.isArray(daily.time)) {
    forecastListEl.innerHTML = "";
    return;
  }

  forecastListEl.innerHTML = daily.time
    .map((dateStr, index) => {
      const code = daily.weather_code[index];
      const maxTemp = Math.round(daily.temperature_2m_max[index]);
      const minTemp = Math.round(daily.temperature_2m_min[index]);
      const { emoji, label } = getWeatherMeta(code);

      return `
        <div class="forecast-item" title="${label}">
          <span class="forecast-day">${index === 0 ? "Today" : formatDayName(dateStr)}</span>
          <span class="forecast-emoji">${emoji}</span>
          <span class="forecast-temps"><strong>${maxTemp}°</strong> / ${minTemp}°</span>
        </div>
      `;
    })
    .join("");
}

function renderWeatherUI(data, locationInfo) {
  const current = data.current;
  const meta = getWeatherMeta(current.weather_code);

  const regionParts = [locationInfo.name, locationInfo.admin1, locationInfo.country].filter(Boolean);
  cityNameEl.textContent = regionParts.join(", ");
  weatherDescEl.textContent = meta.label;
  weatherEmojiEl.textContent = meta.emoji;
  tempEl.textContent = `${Math.round(current.temperature_2m)}°C`;
  humidityEl.textContent = `${Math.round(current.relative_humidity_2m)}%`;
  windEl.textContent = `${Number(current.wind_speed_10m).toFixed(1)} km/h`;

  renderSevenDayForecast(data.daily);
  cardEl.classList.remove("hidden");
}

function showError(message) {
  errorEl.textContent = message;
  cardEl.classList.add("hidden");
}

function clearError() {
  errorEl.textContent = "";
}

function toggleLoading(isLoading) {
  loadingEl.classList.toggle("hidden", !isLoading);
  searchBtnEl.disabled = isLoading;
  locationBtnEl.disabled = isLoading;
}

// Recent Searches (localStorage)
function getRecentCities() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecentCity(cityName) {
  const cleanName = cityName.trim();
  if (!cleanName) return;

  const existing = getRecentCities().filter(
    (item) => item.toLowerCase() !== cleanName.toLowerCase()
  );
  const updated = [cleanName, ...existing].slice(0, MAX_RECENT);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }

  renderRecentCities();
}

function clearRecentCities() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  renderRecentCities();
}

function renderRecentCities() {
  const cities = getRecentCities();
  if (cities.length === 0) {
    recentSectionEl.classList.add("hidden");
    recentListEl.innerHTML = "";
    return;
  }

  recentSectionEl.classList.remove("hidden");
  recentListEl.innerHTML = cities
    .map(
      (city) => `<button type="button" class="recent-chip" data-city="${city}">${city}</button>`
    )
    .join("");
}

async function searchByCity(rawCity) {
  clearError();

  const validation = validateCityInput(rawCity);
  if (!validation.valid) {
    showError(validation.message);
    return;
  }

  toggleLoading(true);
  try {
    const locationInfo = await getCityCoordinates(validation.value);
    const weatherData = await fetchWeatherAndForecast(locationInfo.lat, locationInfo.lon);
    renderWeatherUI(weatherData, locationInfo);
    saveRecentCity(locationInfo.name);
  } catch (error) {
    if (error.name === "TypeError") {
      showError("Network error: Please check your internet connection.");
    } else {
      showError(error.message);
    }
  } finally {
    toggleLoading(false);
  }
}

function handleLocationClick() {
  if (!navigator.geolocation) {
    showError("Geolocation is not supported by your browser.");
    return;
  }

  clearError();
  toggleLoading(true);

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      try {
        const { latitude, longitude } = position.coords;
        const weatherData = await fetchWeatherAndForecast(latitude, longitude);
        const locationInfo = {
          name: "Current Location",
          admin1: "",
          country: ""
        };
        renderWeatherUI(weatherData, locationInfo);
      } catch (error) {
        if (error.name === "TypeError") {
          showError("Network error: Please check your internet connection.");
        } else {
          showError(error.message);
        }
      } finally {
        toggleLoading(false);
      }
    },
    (geoError) => {
      toggleLoading(false);
      if (geoError.code === geoError.PERMISSION_DENIED) {
        showError("Location permission denied. Please search by city name.");
      } else {
        showError("Unable to retrieve your location. Please try again.");
      }
    }
  );
}

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  searchByCity(inputEl.value);
});

locationBtnEl.addEventListener("click", handleLocationClick);

recentListEl.addEventListener("click", (event) => {
  const chip = event.target.closest(".recent-chip");
  if (!chip) return;
  const city = chip.dataset.city;
  inputEl.value = city;
  searchByCity(city);
});

clearRecentBtnEl.addEventListener("click", clearRecentCities);

renderRecentCities();