(function () {
  "use strict";

  const DEFAULT_BOT_URL = "https://t.me/Ex88ru_bot";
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

  function renderRates(rates) {
    ratesList.innerHTML = rates.slice(0, 5).map((rate) =>
      '<li class="office-rate"><span class="office-rate__pair"><span class="office-rate__flags" aria-hidden="true">' + rate.flags +
      '</span>' + rate.pair.replace(" → ", " в ") + '</span><span class="office-rate__value">от ' + rate.price +
      ' <small>' + rate.pay + ' за 1 ' + rate.unit + '</small></span></li>'
    ).join("");
    ratesList.setAttribute("aria-busy", "false");
  }

  // The public API is intentionally polled from the display itself. This is a static page,
  // so no proxy or server-side cache can silently make the board's quoted rate stale.
  async function loadBotUrl() {
    setQr(DEFAULT_BOT_URL);
    try {
      const response = await fetch("https://ex-88.pro/api/admin/public-config", { headers: { Accept: "application/json" } });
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
      ratesList.innerHTML = '<li class="office-rate">Курсы временно недоступны</li>';
      ratesList.setAttribute("aria-busy", "false");
    },
    setStatus(state) {
      ratesStatus.textContent = {
        loading: "Загружаем курсы…",
        refreshing: "Обновляем курсы…",
        ready: "Курсы актуальны",
        offline: "Нет связи · кэш",
        error: "Курсы недоступны",
      }[state] || "Курсы недоступны";
    },
    setUpdated(value, cached) {
      const label = cached ? "Последнее известное обновление: " : "Последнее обновление: ";
      ratesNote.textContent = label + new Date(value).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) + " · Курс зависит от суммы и может меняться";
    },
  });
}());
