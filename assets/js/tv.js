(function () {
  "use strict";
  const rates = document.getElementById("tv-rates");
  const status = document.getElementById("tv-status");
  const updated = document.getElementById("tv-updated");
  const clock = document.getElementById("tv-clock");
  const time = (value) => new Date(value).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });
  const statusText = { loading: "Загружаем курсы…", refreshing: "Обновляем курсы…", ready: "Курсы актуальны", offline: "Нет связи · показаны последние курсы", error: "Курсы пока недоступны" };
  function render(items) {
    rates.innerHTML = items.map((item) => `<article class="tv-rate"><div class="tv-rate__pair"><span aria-hidden="true">${item.flags}</span><span>${item.pair}</span></div><div class="tv-rate__number">${item.price}<small>${item.pay} за 1 ${item.unit}</small></div></article>`).join("");
    rates.setAttribute("aria-busy", "false");
  }
  function setStatus(value) { status.textContent = statusText[value] || statusText.error; status.dataset.state = value; }
  function renderError() { rates.innerHTML = '<p class="tv-error">Курсы временно недоступны. Повторим попытку автоматически.</p>'; rates.setAttribute("aria-busy", "false"); }
  function setUpdated(value, cached) { updated.textContent = (cached ? "Последнее известное обновление: " : "Последнее обновление: ") + time(value); }
  function tick() { clock.textContent = new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }); }
  tick(); window.setInterval(tick, 1000);
  window.Ex88RatesDisplay.createDisplay({ render, renderError, setStatus, setUpdated });
}());
