(function () {
  "use strict";

  const API = "https://back.ex-88.pro/api";
  const REFRESH_MS = 30 * 60 * 1000;
  const RETRY_MS = 60 * 1000;
  const CACHE_KEY = "ex88-display-rates-v1";
  const CURRENCIES = {
    RUB: { label: "RUB", flag: "🇷🇺" },
    THB: { label: "THB", flag: "🇹🇭" },
    "USD ONLINE": { label: "USD", flag: "🇺🇸" },
    USD: { label: "USD", flag: "🇺🇸" },
  };

  function formatRate(value) {
    const decimals = value >= 100 ? 2 : value >= 1 ? 2 : 4;
    return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: decimals });
  }

  function view(rate) {
    const ranges = Array.isArray(rate.ranges) ? rate.ranges : [];
    const range = ranges.find((item) => !item.receiveMethodId) || ranges[0];
    const fromRate = Number(range && range.fromRate);
    const toRate = Number(range && range.toRate);
    if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) return null;
    const from = CURRENCIES[rate.fromCurrency] || { label: rate.fromCurrency, flag: "" };
    const to = CURRENCIES[rate.toCurrency] || { label: rate.toCurrency, flag: "" };
    const unitIsTo = fromRate >= toRate;
    const price = unitIsTo ? fromRate / toRate : toRate / fromRate;
    return {
      flags: from.flag + to.flag,
      pair: from.label + " → " + to.label,
      price: formatRate(price),
      priceValue: price,
      pay: unitIsTo ? from.label : to.label,
      unit: unitIsTo ? to.label : from.label,
    };
  }

  function readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
      return cached && Array.isArray(cached.rates) && cached.updatedAt ? cached : null;
    } catch (error) { return null; }
  }

  function saveCache(rates, updatedAt) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ rates, updatedAt })); } catch (error) {}
  }

  function getJson() {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    return fetch(API + "/rates", { headers: { Accept: "application/json" }, signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .finally(() => window.clearTimeout(timeout));
  }

  function createDisplay({ render, renderError, setStatus, setUpdated }) {
    let timer;
    let hasData = false;

    function apply(rawRates, updatedAt, cached) {
      const rates = (Array.isArray(rawRates) ? rawRates : [])
        .sort((a, b) => Number(a.order) - Number(b.order))
        .map(view).filter(Boolean).slice(0, 8);
      if (!rates.length) throw new Error("No display rates");
      render(rates);
      hasData = true;
      setUpdated(updatedAt, cached);
    }

    function schedule(delay) {
      window.clearTimeout(timer);
      timer = window.setTimeout(load, delay);
    }

    async function load() {
      setStatus(hasData ? "refreshing" : "loading");
      try {
        const raw = await getJson();
        const updatedAt = new Date().toISOString();
        apply(raw, updatedAt, false);
        saveCache(raw, updatedAt);
        setStatus("ready");
        schedule(REFRESH_MS);
      } catch (error) {
        if (!hasData) {
          const cached = readCache();
          if (cached) {
            try { apply(cached.rates, cached.updatedAt, true); } catch (ignored) {}
          }
          if (!hasData && typeof renderError === "function") renderError();
        }
        setStatus(hasData ? "offline" : "error");
        schedule(RETRY_MS);
      }
    }

    window.addEventListener("online", () => { schedule(0); });
    load();
  }

  window.Ex88RatesDisplay = { createDisplay };
}());
