import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  CalendarDays,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  Moon,
  RefreshCw,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import { useLanguage } from '../../../shared/context/LanguageContext';
import {
  getRealtimeWeather,
  RealtimeWeatherData,
} from '../services/weatherService';
import { detectUserLocation, getDefaultUserLocation, resolveUserLocation, UserLocation } from '../services/userLocation';

function WeatherConditionIcon({
  code,
  iconUrl,
  description,
  size = 'lg',
}: {
  code?: string;
  iconUrl?: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const isLg = size === 'lg';
  const iconSizeClass = isLg ? 'h-8 w-8' : size === 'md' ? 'h-6 w-6' : 'h-5 w-5';
  const containerClass = isLg
    ? 'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 p-2.5 ring-1 ring-white/30 backdrop-blur-md shadow-[0_4px_16px_rgba(0,0,0,0.2)]'
    : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800/80 ring-1 ring-slate-200/60 dark:ring-slate-700/60 shadow-sm';

  const c = (code || '').trim().toLowerCase();

  let iconNode = <Sun className={`${iconSizeClass} text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]`} />;

  if (c === '01n') {
    iconNode = <Moon className={`${iconSizeClass} text-amber-200 fill-amber-200/30 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]`} />;
  } else if (c === '01d') {
    iconNode = <Sun className={`${iconSizeClass} text-amber-300 fill-amber-300/30 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]`} />;
  } else if (c === '02n') {
    iconNode = <CloudMoon className={`${iconSizeClass} text-amber-200 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]`} />;
  } else if (c === '02d') {
    iconNode = <CloudSun className={`${iconSizeClass} text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]`} />;
  } else if (c === '03d' || c === '03n' || c === '04d' || c === '04n') {
    iconNode = <Cloud className={`${iconSizeClass} ${isLg ? 'text-sky-200' : 'text-sky-500 dark:text-sky-400'} drop-shadow-[0_0_6px_rgba(186,230,253,0.5)]`} />;
  } else if (c === '09d' || c === '09n') {
    iconNode = <CloudDrizzle className={`${iconSizeClass} ${isLg ? 'text-cyan-300' : 'text-cyan-600 dark:text-cyan-400'} drop-shadow-[0_0_6px_rgba(103,232,249,0.5)]`} />;
  } else if (c === '10d' || c === '10n') {
    iconNode = <CloudRain className={`${iconSizeClass} ${isLg ? 'text-sky-300' : 'text-sky-600 dark:text-sky-400'} drop-shadow-[0_0_6px_rgba(125,211,252,0.5)]`} />;
  } else if (c === '11d' || c === '11n') {
    iconNode = <CloudLightning className={`${iconSizeClass} text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]`} />;
  } else if (c === '13d' || c === '13n') {
    iconNode = <Snowflake className={`${iconSizeClass} ${isLg ? 'text-sky-100' : 'text-sky-400'} drop-shadow-[0_0_6px_rgba(224,242,254,0.5)]`} />;
  } else if (c === '50d' || c === '50n') {
    iconNode = <CloudFog className={`${iconSizeClass} ${isLg ? 'text-teal-200' : 'text-teal-500'} drop-shadow-[0_0_6px_rgba(153,246,228,0.5)]`} />;
  } else if (iconUrl) {
    iconNode = (
      <img
        src={iconUrl}
        alt={description || 'Weather condition'}
        className={`${iconSizeClass} drop-shadow-md`}
        loading="eager"
      />
    );
  }

  return <div className={containerClass}>{iconNode}</div>;
}

export function WeatherWidget() {
  const { t } = useLanguage();
  const [weather, setWeather] = useState<RealtimeWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [location, setLocation] = useState<UserLocation>(() => resolveUserLocation());
  const locationRef = useRef(location);
  locationRef.current = location;

  // Guard against stale/invalid location state (e.g. preserved across HMR)
  const safeLocation: UserLocation =
    Number.isFinite(location?.lat) && Number.isFinite(location?.lon) ? location : getDefaultUserLocation();
  const locationUnavailable = safeLocation.source === 'default';

  const loadWeather = useCallback(async (isManualRefresh = false, locOverride?: UserLocation) => {
    if (isManualRefresh) setRefreshing(true);
    const loc = locOverride ?? locationRef.current;
    const validLoc = Number.isFinite(loc?.lat) && Number.isFinite(loc?.lon) ? loc : getDefaultUserLocation();
    try {
      const data = await getRealtimeWeather(isManualRefresh, {
        lat: validLoc.lat,
        lon: validLoc.lon,
        name: validLoc.name,
      });
      setWeather(data);
    } catch (err) {
      console.error('Weather load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWeather();
    // Request device location once; weather then follows the detected place
    detectUserLocation().then((loc) => {
      setLocation(loc);
      loadWeather(false, loc);
    });
    // Auto-refresh every 10 minutes
    const interval = setInterval(() => {
      loadWeather(false);
    }, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [loadWeather]);

  const handleDetectLocation = async () => {
    setLocating(true);
    const loc = await detectUserLocation(true);
    setLocation(loc);
    setLocating(false);
    loadWeather(true, loc);
  };

  if (loading) {
    return (
      <div className="portal-card overflow-hidden rounded-2xl border border-green-200/80 shadow-sm dark:border-green-900/50 min-h-[290px] animate-pulse">
        <div className="rounded-t-2xl bg-gradient-to-br from-green-800 via-green-700 to-lime-700 px-5 py-4 text-white">
          <div className="flex items-center justify-between">
            <div className="space-y-1.5">
              <div className="h-4 w-36 rounded-md bg-white/30" />
              <div className="h-3 w-24 rounded-md bg-lime-200/30" />
            </div>
            <div className="h-7 w-20 rounded-full bg-white/20" />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="h-9 w-28 rounded-xl bg-white/20" />
            <div className="h-12 w-12 rounded-2xl bg-white/20" />
          </div>
        </div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="h-12 rounded-xl bg-green-50 dark:bg-green-950/30" />
            <div className="h-12 rounded-xl bg-green-50 dark:bg-green-950/30" />
            <div className="h-12 rounded-xl bg-green-50 dark:bg-green-950/30" />
          </div>
          <div className="grid grid-cols-5 gap-2">
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
          </div>
        </div>
      </div>
    );
  }

  if (!weather) {
    return (
      <div className="portal-card rounded-2xl p-5 text-sm text-red-600 dark:text-red-400">
        <p className="font-semibold">{t('Unable to load weather data.', 'వాతావరణ డేటా లోడ్ కాలేదు.')}</p>
        <button
          onClick={() => loadWeather(true)}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t('Retry', 'మళ్ళీ ప్రయత్నించండి')}
        </button>
      </div>
    );
  }

  const isUsingOpenWeather = weather.source === 'openweather';

  return (
    <div className="portal-card overflow-hidden rounded-2xl border border-green-200/80 shadow-sm dark:border-green-900/50">
      {/* Header + Current Weather */}
      <div className="rounded-t-2xl bg-gradient-to-br from-green-800 via-green-700 to-lime-700 px-4 py-4 text-white sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-black tracking-tight">
                {locationUnavailable ? t('Live Weather', 'లైవ్ వాతావరణం') : safeLocation.name}
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-lime-100">
                <span className={`h-1.5 w-1.5 rounded-full ${isUsingOpenWeather ? 'bg-lime-300 animate-pulse' : 'bg-lime-200'}`} />
                {isUsingOpenWeather ? 'Live' : weather.source === 'openmeteo' ? 'Open-Meteo' : 'Est.'}
              </span>
            </div>
            <p className="text-xs text-lime-100/85">
              {locationUnavailable
                ? safeLocation.error === 'denied'
                  ? t('Location access denied — tap pin to allow', 'స్థాన అనుమతి లేదు — పిన్ నొక్కండి')
                  : t('Location unavailable — tap pin to detect', 'స్థానం లేదు — పిన్ నొక్కండి')
                : `${safeLocation.district || safeLocation.state} · ${t('Updated', 'అప్‌డేట్')} ${weather.lastUpdated}`}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => loadWeather(true)}
              disabled={refreshing}
              title={t('Refresh live weather data', 'లైవ్ వాతావరణాన్ని రీఫ్రెష్ చేయండి')}
              aria-label={t('Refresh weather', 'వాతావరణం రిఫ్రెష్')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white transition hover:bg-white/25 active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleDetectLocation}
              disabled={locating}
              title={t('Use my current location', 'నా ప్రస్తుత స్థానాన్ని ఉపయోగించండి')}
              aria-label={t('Detect location', 'స్థానాన్ని గుర్తించండి')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-green-800 shadow-xs transition hover:bg-lime-50 active:scale-95 disabled:opacity-50"
            >
              <MapPin className={`h-4 w-4 ${locating ? 'animate-pulse text-green-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* Hero Temp Row */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-black/15 px-3.5 py-2.5 ring-1 ring-white/15 backdrop-blur-xs">
          <div className="flex min-w-0 items-center gap-3">
            <WeatherConditionIcon
              code={weather.iconCode}
              iconUrl={weather.iconUrl}
              description={weather.description}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="whitespace-nowrap text-2xl font-black tracking-tight text-white sm:text-3xl">{weather.temp}°C</span>
                <span className="whitespace-nowrap text-xs font-medium text-lime-100/90">
                  {t('Feels', 'అనుభూతి')} {weather.feelsLike}°C
                </span>
              </div>
              <p className="truncate text-xs font-semibold capitalize text-lime-50">{weather.description}</p>
            </div>
          </div>

          <div className="shrink-0 text-right text-xs text-lime-100/90">
            <p className="font-bold text-white">
              {weather.tempMax}° / <span className="text-lime-200">{weather.tempMin}°</span>
            </p>
            {weather.sunrise && weather.sunset && (
              <p className="mt-0.5 flex items-center justify-end gap-2 text-[11px]">
                <span className="inline-flex items-center gap-0.5"><Sunrise className="h-3 w-3 text-amber-300" />{weather.sunrise}</span>
                <span className="inline-flex items-center gap-0.5"><Sunset className="h-3 w-3 text-orange-300" />{weather.sunset}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Compact Metrics Strip */}
      <div className="grid grid-cols-3 gap-2.5 bg-green-50/50 p-3.5 dark:bg-green-950/20 sm:px-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-green-200/70 bg-white px-3 py-2 dark:border-green-900/40 dark:bg-slate-900/80">
          <Droplets className="h-4 w-4 shrink-0 text-green-600 dark:text-lime-400" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t('Humidity', 'తేమ')}</p>
            <p className="text-sm font-black text-slate-900 dark:text-white">{weather.humidity}%</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-green-200/70 bg-white px-3 py-2 dark:border-green-900/40 dark:bg-slate-900/80">
          <CloudRain className="h-4 w-4 shrink-0 text-green-600 dark:text-lime-400" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t('Rain', 'వర్షం')}</p>
            <p className="text-sm font-black text-slate-900 dark:text-white">
              {weather.rainToday} mm <span className="text-[11px] font-bold text-green-700 dark:text-lime-300">({weather.rainChanceToday}%)</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-green-200/70 bg-white px-3 py-2 dark:border-green-900/40 dark:bg-slate-900/80">
          <Wind className="h-4 w-4 shrink-0 text-green-600 dark:text-lime-400" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t('Wind', 'గాలి')}</p>
            <p className="truncate text-sm font-black text-slate-900 dark:text-white">
              {weather.windSpeed} <span className="text-[11px] font-semibold text-slate-500">km/h</span>
            </p>
          </div>
        </div>
      </div>

      {/* 5-Day Forecast */}
      {weather.forecast && weather.forecast.length > 0 && (
        <div className="border-t border-green-100 p-3.5 dark:border-green-900/40 sm:px-4">
          <div className="mb-2.5 flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-green-700 dark:text-lime-400" />
            <h4 className="text-xs font-black uppercase tracking-wider text-green-900 dark:text-lime-200">
              {t('5-Day Forecast', '5-రోజుల అంచనా')}
            </h4>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {weather.forecast.slice(0, 5).map((day, index) => {
              const label =
                index === 0
                  ? t('Today', 'ఈరోజు')
                  : index === 1
                    ? t('Tomorrow', 'రేపు')
                    : day.dayLabel;

              return (
                <article
                  key={day.date}
                  className="flex flex-col items-center justify-between rounded-xl border border-green-100 bg-green-50/40 p-2.5 text-center transition hover:border-green-400/60 hover:bg-green-50 dark:border-green-900/40 dark:bg-slate-950/60 dark:hover:border-lime-600/40"
                >
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-green-900 dark:text-lime-200">
                    {label}
                  </p>
                  <div className="my-1">
                    <WeatherConditionIcon
                      code={day.iconCode}
                      iconUrl={day.iconUrl}
                      description={day.description}
                      size="sm"
                    />
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {day.tempMax}° <span className="text-slate-400">/ {day.tempMin}°</span>
                  </p>
                  <p className="mt-0.5 text-[10px] font-bold text-green-700 dark:text-lime-300">
                    {day.probability}% {t('rain', 'వర్షం')}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
