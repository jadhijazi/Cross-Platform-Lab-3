const WEATHER_CODE_MAP = {
    0: { description: 'Clear sky', emoji: '☀️' },
    1: { description: 'Mainly clear', emoji: '🌤️' },
    2: { description: 'Partly cloudy', emoji: '⛅' },
    3: { description: 'Overcast', emoji: '☁️' },
    45: { description: 'Foggy', emoji: '🌫️' },
    48: { description: 'Depositing rime fog', emoji: '🌫️' },
    51: { description: 'Light drizzle', emoji: '🌧️' },
    53: { description: 'Moderate drizzle', emoji: '🌧️' },
    55: { description: 'Dense drizzle', emoji: '🌧️' },
    61: { description: 'Slight rain', emoji: '🌧️' },
    63: { description: 'Moderate rain', emoji: '🌧️' },
    65: { description: 'Heavy rain', emoji: '⛈️' },
    71: { description: 'Slight snow', emoji: '🌨️' },
    73: { description: 'Moderate snow', emoji: '🌨️' },
    75: { description: 'Heavy snow', emoji: '❄️' },
    77: { description: 'Snow grains', emoji: '❄️' },
    80: { description: 'Slight rain showers', emoji: '🌧️' },
    81: { description: 'Moderate rain showers', emoji: '⛈️' },
    82: { description: 'Violent rain showers', emoji: '⛈️' },
    85: { description: 'Slight snow showers', emoji: '🌨️' },
    86: { description: 'Heavy snow showers', emoji: '❄️' },
    95: { description: 'Thunderstorm', emoji: '⛈️' },
    96: { description: 'Thunderstorm with hail', emoji: '⛈️' },
    99: { description: 'Thunderstorm with hail', emoji: '⛈️' },
};

let debounceTimer;
let lastSearchTime = 0;
const DEBOUNCE_DELAY = 500;
const REQUEST_TIMEOUT = 10000;

const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const errorBanner = document.getElementById('error-banner');
const errorMessage = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const validationMessage = document.getElementById('validation-message');
const forecastGrid = document.getElementById('forecast-grid');

document.addEventListener('DOMContentLoaded', () => {
    searchBtn.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    });

    searchInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        const city = searchInput.value.trim();
        if (city.length >= 2) {
            debounceTimer = setTimeout(() => {
                handleSearch();
            }, DEBOUNCE_DELAY);
        }
    });

    retryBtn.addEventListener('click', handleSearch);
    generateSkeletonForecast();
});

async function handleSearch() {
    const city = searchInput.value.trim();

    if (city.length < 2) {
        showValidationMessage('Please enter at least 2 characters');
        return;
    }

    const now = Date.now();
    if (now - lastSearchTime < DEBOUNCE_DELAY) {
        return;
    }
    lastSearchTime = now;

    hideValidationMessage();
    closeErrorBanner();
    showLoadingState();

    try {
        console.log(`Searching for city: ${city}`);
        const { latitude, longitude, cityName } = await geocodeCity(city);

        if (!latitude || !longitude) {
            throw new Error(`City "${city}" not found. Please try another search.`);
        }

        console.log(`Fetching weather for: ${cityName} (${latitude}, ${longitude})`);
        const weatherData = await fetchWeatherData(latitude, longitude);

        populateCurrentWeather(cityName, weatherData);
        populateForecast(weatherData);

        console.log(`Fetching local time for: ${cityName}`);
        fetchLocalTime(latitude, longitude, cityName);

    } catch (error) {
        displayError(error.message);
        console.error('Error:', error);
        showErrorLoadingState();
    }
}

async function geocodeCity(city) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!response.ok) {
            throw new Error(`Geocoding API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        if (!data.results || data.results.length === 0) {
            return { latitude: null, longitude: null, cityName: null };
        }

        const result = data.results[0];
        const cityName = `${result.name}${result.admin1 ? ', ' + result.admin1 : ''}${result.country ? ', ' + result.country : ''}`;

        return {
            latitude: result.latitude,
            longitude: result.longitude,
            cityName: cityName,
        };

    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error('Request timeout (10 seconds). Please try again.');
        }
        throw new Error(`Network error during geocoding: ${error.message}`);
    }
}

async function fetchWeatherData(latitude, longitude) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!response.ok) {
            throw new Error(`Weather API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        if (!data.current || !data.daily) {
            throw new Error('Invalid API response structure');
        }

        return data;

    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error('Request timeout (10 seconds). Please try again.');
        }
        throw new Error(`Network error fetching weather: ${error.message}`);
    }
}

function fetchLocalTime(latitude, longitude, cityName) {
    const timeZoneUrl = `https://worldtimeapi.org/api/timezone`;

    $.getJSON(timeZoneUrl)
        .done(function (timezones) {
            let timezone = 'UTC';

            if (timezones.length > 0) {
                timezone = timezones[0];
            }

            fetch(`https://worldtimeapi.org/api/timezone/${timezone}`)
                .then((response) => {
                    if (!response.ok) {
                        throw new Error(`API error: ${response.status}`);
                    }
                    return response.json();
                })
                .then((data) => {
                    const localDateTime = new Date(data.datetime);
                    const timeString = localDateTime.toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: true,
                    });

                    updateLocalTime(timeString);
                })
                .catch(() => {
                    updateLocalTime(getBrowserLocalTime());
                });
        })
        .fail(function () {
            console.log('WorldTimeAPI unavailable, using browser local time');
            updateLocalTime(getBrowserLocalTime());
        })
        .always(function () {
            const timestamp = new Date().toLocaleString('en-US', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
            });
            console.log(`[${timestamp}] Time API request completed`);
        });
}

function getBrowserLocalTime() {
    const now = new Date();
    return now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    });
}

function updateLocalTime(timeString) {
    const localTimeEl = document.getElementById('local-time');
    localTimeEl.textContent = `${timeString}`;
    localTimeEl.classList.remove('skeleton');
}

function populateCurrentWeather(cityName, weatherData) {
    const current = weatherData.current;
    const weatherInfo = WEATHER_CODE_MAP[current.weather_code] || {
        description: 'Unknown',
        emoji: '❓',
    };

    const cityNameEl = document.getElementById('city-name');
    cityNameEl.textContent = cityName;
    cityNameEl.classList.remove('skeleton');

    const tempEl = document.getElementById('current-temp');
    tempEl.textContent = `${current.temperature_2m}°C`;
    tempEl.classList.remove('skeleton');

    const descEl = document.getElementById('weather-desc');
    descEl.textContent = weatherInfo.description;
    descEl.classList.remove('skeleton');

    const iconEl = document.getElementById('weather-icon');
    iconEl.textContent = weatherInfo.emoji;
    iconEl.classList.remove('skeleton', 'skeleton-icon');

    const humidityEl = document.getElementById('humidity');
    humidityEl.textContent = `${current.relative_humidity_2m}%`;
    humidityEl.classList.remove('skeleton');

    const windEl = document.getElementById('windspeed');
    windEl.textContent = `${current.wind_speed_10m} km/h`;
    windEl.classList.remove('skeleton');
}

function populateForecast(weatherData) {
    const daily = weatherData.daily;
    forecastGrid.innerHTML = '';

    const dates = daily.time;
    const highs = daily.temperature_2m_max;
    const lows = daily.temperature_2m_min;
    const codes = daily.weather_code;

    for (let i = 0; i < 7; i++) {
        const date = new Date(dates[i]);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const weatherInfo = WEATHER_CODE_MAP[codes[i]] || {
            description: 'Unknown',
            emoji: '❓',
        };

        const card = document.createElement('div');
        card.className = 'forecast-card';
        card.innerHTML = `
            <div class="forecast-day">${dayName}</div>
            <div class="forecast-icon">${weatherInfo.emoji}</div>
            <div class="forecast-temps">
                <span class="forecast-high">${Math.round(highs[i])}°</span>
                <span class="forecast-low">${Math.round(lows[i])}°</span>
            </div>
        `;

        forecastGrid.appendChild(card);
    }
}

function showLoadingState() {
    document.getElementById('city-name').classList.add('skeleton', 'skeleton-text');
    document.getElementById('local-time').classList.add('skeleton', 'skeleton-text');
    document.getElementById('weather-icon').classList.add('skeleton', 'skeleton-icon');
    document.getElementById('current-temp').classList.add('skeleton', 'skeleton-temp');
    document.getElementById('weather-desc').classList.add('skeleton', 'skeleton-text');
    document.getElementById('humidity').classList.add('skeleton', 'skeleton-text');
    document.getElementById('windspeed').classList.add('skeleton', 'skeleton-text');

    generateSkeletonForecast();
}

function generateSkeletonForecast() {
    forecastGrid.innerHTML = '';
    for (let i = 0; i < 7; i++) {
        const card = document.createElement('div');
        card.className = 'forecast-card';
        card.innerHTML = `
            <div class="skeleton skeleton-text" style="width: 60%; margin: 0 auto;"></div>
            <div class="skeleton skeleton-icon" style="margin: 12px auto;"></div>
            <div class="skeleton skeleton-text" style="width: 70%; margin: 12px auto;"></div>
        `;
        forecastGrid.appendChild(card);
    }
}

function showErrorLoadingState() {
    generateSkeletonForecast();

    document.getElementById('city-name').classList.add('skeleton', 'skeleton-text');
    document.getElementById('local-time').classList.add('skeleton', 'skeleton-text');
    document.getElementById('weather-icon').classList.add('skeleton', 'skeleton-icon');
    document.getElementById('current-temp').classList.add('skeleton', 'skeleton-temp');
    document.getElementById('weather-desc').classList.add('skeleton', 'skeleton-text');
    document.getElementById('humidity').classList.add('skeleton', 'skeleton-text');
    document.getElementById('windspeed').classList.add('skeleton', 'skeleton-text');
}

function displayError(message) {
    errorMessage.textContent = message;
    errorBanner.classList.remove('hidden');
}

function closeErrorBanner() {
    errorBanner.classList.add('hidden');
}

function showValidationMessage(message) {
    validationMessage.textContent = message;
    validationMessage.classList.remove('hidden');
}

function hideValidationMessage() {
    validationMessage.classList.add('hidden');
}

console.log('WeatherNow Dashboard initialized');
console.log('APIs in use:');
console.log('  - Fetch API: Open-Meteo Geocoding & Weather');
console.log('  - jQuery AJAX: WorldTimeAPI');