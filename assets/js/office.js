(function () {
  "use strict";

  const DEFAULT_BOT_URL = "https://t.me/Ex88ru_bot";
  const qrLink = document.getElementById("office-qr-link");
  const qrImage = document.getElementById("office-qr-image");
  const ratesList = document.getElementById("office-rates-list");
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

  // Selling USD for baht: the quoted rate is for 100-dollar bills; all other bills are 1 baht lower.
  const SMALL_BILL_DISCOUNT_THB = 1;

  function formatRate(value) {
    return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Flag emoji are missing on Windows and on many TV browsers (they show "RU" or an empty box), so the known
  // flags are drawn as images; an unknown flag stays an emoji. Each flag is its own element so the gap
  // between the two flags is real spacing.
  const FLAG_IMAGES = { RU: "assets/img/flags/ru.svg", TH: "assets/img/flags/th.svg", US: "assets/img/flags/us.svg" };

  function flagCode(flag) {
    return Array.from(flag).map((ch) => String.fromCharCode(ch.codePointAt(0) - 0x1f1e6 + 65)).join("");
  }

  function flagsHtml(flags) {
    return (flags.match(/\p{RI}\p{RI}/gu) || [flags]).map((flag) => {
      const src = FLAG_IMAGES[flagCode(flag)];
      return src ? '<img class="office-rate__flag" src="' + src + '" width="36" height="24" alt="">' : '<span>' + flag + '</span>';
    }).join("");
  }

  function rowHtml(rate, price, sub) {
    return '<li class="office-rate"><span class="office-rate__pair"><span class="office-rate__flags" aria-hidden="true">' +
      flagsHtml(rate.flags) + '</span><span class="office-rate__name">' + rate.pair.replace(" → ", " to ") +
      (sub ? '<small class="office-rate__sub">' + sub + '</small>' : '') + '</span></span>' +
      '<span class="office-rate__value">' + price + ' <small>' + rate.pay + ' per 1 ' + rate.unit + '</small></span></li>';
  }

  function renderRates(rates) {
    const rows = [];
    rates.forEach((rate) => {
      const isUsdToThb = rate.pair === "USD → THB" && rate.pay === "THB" && Number.isFinite(rate.priceValue);
      if (!isUsdToThb) {
        rows.push(rowHtml(rate, rate.price, ""));
        return;
      }
      rows.push(rowHtml(rate, rate.price, "$100 bills"));
      rows.push(rowHtml(rate, formatRate(rate.priceValue - SMALL_BILL_DISCOUNT_THB), "other bills"));
    });
    ratesList.innerHTML = rows.slice(0, 6).join("");
    ratesList.setAttribute("aria-busy", "false");
  }

  // The public API is intentionally polled from the display itself. This is a static page,
  // so no proxy or server-side cache can silently make the board's quoted rate stale.
  async function loadBotUrl() {
    setQr(DEFAULT_BOT_URL);
    try {
      const response = await fetch("https://back.ex-88.pro/api/admin/public-config", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const config = await response.json();
      setQr(config.telegramBotUrl);
    } catch (error) {
      // The dependable built-in bot link remains available when the API is temporarily unreachable.
    }
  }

  loadBotUrl();
  window.Ex88RatesDisplay.createDisplay({
    render: renderRates,
    renderError() {
      ratesList.innerHTML = '<li class="office-rate">Rates are temporarily unavailable</li>';
      ratesList.setAttribute("aria-busy", "false");
    },
    setStatus() {},
    setUpdated(value, cached) {
      const label = cached ? "Last known update: " : "Last updated: ";
      // On /tv the disclaimer is its own line above the time (data-time-only), elsewhere both share one line.
      const disclaimer = ratesNote.hasAttribute("data-time-only") ? "" : " · The rate depends on the amount and may change";
      ratesNote.textContent = label + new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) + disclaimer;
    },
  });
}());
