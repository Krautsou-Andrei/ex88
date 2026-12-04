(function () {
  "use strict";

  const API = "https://ex-88.pro/api";
  const DEFAULT_BOT_URL = "https://t.me/Ex88ru_bot";
  const REFRESH_MS = 10 * 60 * 1000;
  const CURRENCIES = {
    RUB: { label: "RUB", flag: "🇷🇺" },
    THB: { label: "THB", flag: "🇹🇭" },
    "USD ONLINE": { label: "USD", flag: "🇺🇸" },
  };
  const qrLink = document.getElementById("office-qr-link");
  const qrImage = document.getElementById("office-qr-image");
  const ratesList = document.getElementById("office-rates-list");
  const ratesStatus = document.getElementById("office-rates-status");
  const ratesNote = document.getElementById("office-rates-note");

  function validUrl(value) {
    return typeof value === "string" && /^https:\/\//.test(value);
  }

  // The URL itself is read from EX-88's public configuration. A local fallback QR keeps the
  // screen usable while the configuration arrives; a changed public URL is then encoded by QRServer.
  function setQr(url) {
    const botUrl = validUrl(url) ? url : DEFAULT_BOT_URL;
    qrLink.href = botUrl;
    if (botUrl === DEFAULT_BOT_URL) return;
    qrImage.src = "https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=0&format=svg&data=" + encodeURIComponent(botUrl);
  }

  function formatRate(value) {
    const decimals = value >= 100 ? 2 : value >= 1 ? 2 : 4;
    return value.toLocaleString("ru-RU", {
      minimumFractionDigits: 2,
      maximumFractionDigits: decimals,
    });
  }

  function currency(code) {
    return CURRENCIES[code] || { label: code, flag: "" };
  }

  function generalRange(rate) {
    const ranges = Array.isArray(rate.ranges) ? rate.ranges : [];
    return ranges.find((range) => !range.receiveMethodId) || ranges[0];
  }

  function rateView(rate) {
    const range = generalRange(rate);
    const fromRate = Number(range && range.fromRate);
    const toRate = Number(range && range.toRate);
    if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) return null;
    const from = currency(rate.fromCurrency);
    const to = currency(rate.toCurrency);
    const unitIsTo = fromRate >= toRate;
    const price = unitIsTo ? fromRate / toRate : toRate / fromRate;
    const pay = unitIsTo ? from.label : to.label;
    const unit = unitIsTo ? to.label : from.label;
    return {
      flags: from.flag + to.flag,
      pair: from.label + " в " + to.label,
      price: formatRate(price),
      pay,
      unit,
    };
  }

  function renderRates(data) {
    const rates = (Array.isArray(data) ? data : [])
      .sort((a, b) => Number(a.order) - Number(b.order))
      .map(rateView)
      .filter(Boolean)
      .slice(0, 5);
    if (!rates.length) throw new Error("No display rates");
    ratesList.innerHTML = rates.map((rate) =>
      '<li class="office-rate"><span class="office-rate__pair"><span class="office-rate__flags" aria-hidden="true">' + rate.flags +
      '</span>' + rate.pair + '</span><span class="office-rate__value">от ' + rate.price +
      ' <small>' + rate.pay + ' за 1 ' + rate.unit + '</small></span></li>'
    ).join("");
    ratesList.setAttribute("aria-busy", "false");
    ratesStatus.textContent = "Актуальные курсы";
    ratesNote.textContent = "Курс зависит от суммы и может меняться";
  }

  // The public API is intentionally polled from the display itself. This is a static page,
  // so no proxy or server-side cache can silently make the board's quoted rate stale.
  async function getJson(path) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(API + path, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function loadRates() {
    try {
      renderRates(await getJson("/rates"));
    } catch (error) {
      ratesList.innerHTML = '<li class="office-rate">Курсы временно недоступны</li>';
      ratesList.setAttribute("aria-busy", "false");
      ratesStatus.textContent = "Нет связи";
      ratesNote.textContent = "Попробуем обновить курсы автоматически";
    }
  }

  async function loadBotUrl() {
    setQr(DEFAULT_BOT_URL);
    try {
      const config = await getJson("/admin/public-config");
      setQr(config.telegramBotUrl);
    } catch (error) {
      // The dependable built-in bot link remains available when the API is temporarily unreachable.
    }
  }

  loadBotUrl();
  loadRates();
  window.setInterval(loadRates, REFRESH_MS);
}());
