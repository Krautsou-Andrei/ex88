(() => {
  "use strict";

  const calculator = document.querySelector("#calculator");
  if (!calculator) return;

  const lang = document.documentElement.lang === "en" ? "en" : "ru";
  const ratesUrl = "https://back.ex-88.pro/api/rates";
  const refreshMs = 30 * 60 * 1000;
  const retryMs = 30 * 1000;
  const botUrl = "https://t.me/Ex88ru_bot";
  const locale = lang === "en" ? "en-US" : "ru-RU";

  const currencies = {
    RUB: { code: "RUB", flag: "🇷🇺", decimals: 0, defaultAmount: 50000, name: { ru: "Рубли", en: "Russian rubles" } },
    THB: { code: "THB", flag: "🇹🇭", decimals: 2, defaultAmount: 20000, name: { ru: "Тайские баты", en: "Thai baht" } },
    "USD ONLINE": { code: "USD", flag: "🇺🇸", decimals: 2, defaultAmount: 500, name: { ru: "Доллары онлайн", en: "US dollars online" } },
  };

  const copy = lang === "en"
    ? {
        available: "Available currencies",
        rateLoading: "Loading current rate…",
        rateError: "Current rates are temporarily unavailable",
        rateMin: "Minimum amount:",
        receive: "How to receive",
        rateNote: "The result is rounded according to the selected method",
        exchange: "Exchange in Telegram",
      }
    : {
        available: "Доступные валюты",
        rateLoading: "Загружаем актуальный курс…",
        rateError: "Актуальные курсы временно недоступны",
        rateMin: "Минимальная сумма:",
        receive: "Как получить",
        rateNote: "Сумма округляется по выбранному способу получения",
        exchange: "Обменять в Telegram",
      };

  const amountFromInput = calculator.querySelector("#amount-from");
  const amountToInput = calculator.querySelector("#amount-to");
  const currencyFromButton = calculator.querySelector("#currency-from");
  const currencyToButton = calculator.querySelector("#currency-to");
  const currencyFromList = calculator.querySelector("#currency-list-from");
  const currencyToList = calculator.querySelector("#currency-list-to");
  const swapButton = calculator.querySelector("#swap-btn");
  const resultRow = calculator.querySelector("#result-row");
  const rateLine = calculator.querySelector("#rate-line");
  const submitButton = calculator.querySelector("#submit-btn");
  const receiveMethod = calculator.querySelector("#receive-method");
  const receiveOptions = calculator.querySelector("#receive-method-options");

  const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const format = (value, decimals) => new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  const currency = (code) => currencies[code] || {
    code,
    flag: "",
    decimals: 2,
    defaultAmount: 0,
    name: { ru: code, en: code },
  };
  const currencyName = (code) => currency(code).name[lang] || currency(code).code;

  const state = {
    from: "RUB",
    to: "THB",
    requested: 50000,
    amountFrom: 50000,
    method: null,
  };
  let pairs = [];
  let status = "loading";
  let refreshTimer = 0;

  function parseRates(data) {
    if (!Array.isArray(data)) return [];
    return data
      .map((item) => ({
        from: item.fromCurrency,
        to: item.toCurrency,
        order: Number(item.order) || 0,
        step: Number(item.roundingStep) || 0,
        methods: (item.receiveMethods || [])
          .filter((method) => method.isActive !== false)
          .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
          .map((method) => ({
            id: method.id,
            rounded: Boolean(method.rounded),
            title: { ru: method.title || method.id, en: method.titleEn || method.title || method.id },
            time: { ru: method.time || "", en: method.timeEn || method.time || "" },
          })),
        ranges: (item.ranges || [])
          .map((range) => ({
            min: Number(range.minAmount) || 0,
            max: range.maxAmount == null ? null : Number(range.maxAmount),
            fromRate: Number.parseFloat(range.fromRate),
            toRate: Number.parseFloat(range.toRate),
            method: range.receiveMethodId || null,
          }))
          .filter((range) => range.min >= 0 && range.fromRate > 0 && range.toRate > 0)
          .sort((a, b) => a.min - b.min),
      }))
      .filter((pair) => currencies[pair.from] && currencies[pair.to] && pair.ranges.length)
      .sort((a, b) => a.order - b.order);
  }

  const findPair = (from, to) => pairs.find((pair) => pair.from === from && pair.to === to);
  const sources = () => [...new Set(pairs.map((pair) => pair.from))];
  const targets = (from) => pairs.filter((pair) => pair.from === from).map((pair) => pair.to);

  function rangesFor(pair, method) {
    const own = method ? pair.ranges.filter((range) => range.method === method) : [];
    const general = pair.ranges.filter((range) => !range.method);
    return own.concat(general).length ? own.concat(general) : pair.ranges;
  }

  function quote(amount, from, to, method) {
    const pair = findPair(from, to);
    if (!pair) return null;
    const ranges = rangesFor(pair, method);
    const sorted = ranges.slice().sort((a, b) => a.min - b.min);
    let range = sorted.find((item) => amount >= item.min && (item.max == null || amount <= item.max));
    const below = !range && amount < sorted[0].min;
    if (!range) range = below ? sorted[0] : sorted[sorted.length - 1];
    let value = amount * range.toRate / range.fromRate;
    const selectedMethod = pair.methods.find((item) => item.id === method);
    const rounded = Boolean(selectedMethod?.rounded && pair.step > 0);
    if (rounded) value = Math.floor(value / pair.step) * pair.step;
    return { pair, range, value, below, rounded };
  }

  function renderButton(button, code) {
    button.querySelector(".currency-select__flag").textContent = currency(code).flag;
    button.querySelector(".currency-select__code").textContent = currency(code).code;
  }

  function renderList(list, codes, selected, onSelect) {
    list.replaceChildren();
    list.setAttribute("aria-label", copy.available);
    codes.forEach((code) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(code === selected));
      const flag = document.createElement("span");
      flag.className = "currency-list__flag";
      flag.textContent = currency(code).flag;
      const codeText = document.createElement("span");
      codeText.className = "currency-list__code";
      codeText.textContent = currency(code).code;
      const name = document.createElement("span");
      name.className = "currency-list__name";
      name.textContent = currencyName(code);
      button.append(flag, codeText, name);
      button.addEventListener("click", () => onSelect(code));
      item.append(button);
      list.append(item);
    });
  }

  function closeLists() {
    currencyFromList.hidden = true;
    currencyToList.hidden = true;
    currencyFromButton.setAttribute("aria-expanded", "false");
    currencyToButton.setAttribute("aria-expanded", "false");
  }

  function toggleList(list, button) {
    const open = list.hidden;
    closeLists();
    list.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  function setRateText(text, warning = false) {
    rateLine.textContent = text;
    rateLine.classList.toggle("is-warning", warning);
  }

  function updateBotLink() {
    const start = [currency(state.from).code, currency(state.to).code, Math.round(state.amountFrom), state.method]
      .filter(Boolean)
      .join("_")
      .replace(/[^A-Za-z0-9_-]/g, "")
      .slice(0, 64);
    submitButton.href = `${botUrl}?start=${encodeURIComponent(start)}`;
  }

  function renderReceiveMethods() {
    const pair = findPair(state.from, state.to);
    const methods = pair ? pair.methods : [];
    receiveMethod.hidden = methods.length === 0;
    receiveMethod.classList.toggle("is-single", methods.length === 1);
    receiveOptions.replaceChildren();
    methods.forEach((method) => {
      const label = document.createElement(methods.length === 1 ? "span" : "label");
      label.className = "receive-method__opt";
      if (methods.length > 1) {
        const input = document.createElement("input");
        input.type = "radio";
        input.name = "receive-method";
        input.value = method.id;
        input.checked = method.id === state.method;
        label.append(input);
      }
      const title = document.createElement("span");
      title.className = "receive-method__title";
      title.textContent = method.title[lang];
      label.append(title);
      if (method.time[lang]) {
        const time = document.createElement("span");
        time.className = "receive-method__time";
        time.textContent = method.time[lang];
        label.append(time);
      }
      receiveOptions.append(label);
    });
  }

  function render() {
    renderButton(currencyFromButton, state.from);
    renderButton(currencyToButton, state.to);
    renderList(currencyFromList, status === "ready" ? sources() : [state.from], state.from, selectFrom);
    renderList(currencyToList, status === "ready" ? targets(state.from) : [state.to], state.to, selectTo);
    if (document.activeElement !== amountFromInput) {
      amountFromInput.value = format(state.amountFrom, currency(state.from).decimals);
    }
    renderReceiveMethods();
    updateBotLink();
    recalculate();
  }

  function recalculate() {
    const loading = status === "loading";
    calculator.setAttribute("aria-busy", String(loading));
    resultRow.classList.toggle("is-loading", loading);
    swapButton.disabled = loading || !findPair(state.to, state.from);
    if (loading) {
      amountToInput.value = "";
      setRateText(copy.rateLoading);
      return;
    }
    if (status !== "ready") {
      amountToInput.value = "—";
      setRateText(copy.rateError, true);
      return;
    }
    if (!(state.requested > 0)) {
      amountToInput.value = "—";
      setRateText("", false);
      return;
    }
    const result = quote(state.requested, state.from, state.to, state.method);
    if (!result) {
      amountToInput.value = "—";
      setRateText(copy.rateError, true);
      return;
    }
    if (result.below) {
      amountToInput.value = "—";
      setRateText(`${copy.rateMin} ${format(result.range.min, 0)} ${currency(state.from).code}`, true);
      return;
    }
    amountToInput.value = format(result.value, currency(state.to).decimals);
    const forward = result.range.toRate / result.range.fromRate;
    const backward = result.range.fromRate / result.range.toRate;
    const rate = numberFormat.format(forward);
    const reverse = numberFormat.format(backward);
    let text = `1 ${currency(state.from).code} = ${rate} ${currency(state.to).code} · 1 ${currency(state.to).code} = ${reverse} ${currency(state.from).code}`;
    if (result.rounded) text += ` · ${copy.rateNote}`;
    setRateText(text);
  }

  function syncMethod() {
    const pair = findPair(state.from, state.to);
    if (!pair || !pair.methods.some((method) => method.id === state.method)) {
      state.method = pair?.methods[0]?.id || null;
    }
  }

  function setPair(from, to, amount) {
    if (status === "ready" && !findPair(from, to)) {
      to = targets(from)[0] || pairs[0]?.to || to;
    }
    state.from = from;
    state.to = to;
    if (amount !== undefined) state.requested = state.amountFrom = amount;
    syncMethod();
    render();
  }

  function selectFrom(code) {
    closeLists();
    setPair(code, targets(code).includes(state.to) ? state.to : targets(code)[0] || state.to,
      code === state.from ? state.requested : currency(code).defaultAmount);
  }

  function selectTo(code) {
    closeLists();
    setPair(state.from, code, state.requested);
  }

  function parseAmount(value) {
    const decimal = lang === "en" ? "." : ",";
    let raw = value.replace(lang === "en" ? /[^\d.]/g : /[^\d.,]/g, "");
    if (lang !== "en") raw = raw.replace(/\./g, ",");
    const parts = raw.split(decimal);
    if (parts.length > 2) raw = `${parts[0]}${decimal}${parts.slice(1).join("")}`;
    if (raw !== value) amountFromInput.value = raw;
    return raw ? Number.parseFloat(raw.replace(",", ".")) || 0 : 0;
  }

  async function loadRates() {
    try {
      const response = await fetch(ratesUrl, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const nextPairs = parseRates(await response.json());
      if (!nextPairs.length) throw new Error("No public rates");
      pairs = nextPairs;
      status = "ready";
      if (!findPair(state.from, state.to)) setPair(state.from, state.to);
      syncMethod();
      render();
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(loadRates, refreshMs);
    } catch {
      if (status !== "ready") {
        status = "error";
        render();
      }
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(loadRates, status === "ready" ? refreshMs : retryMs);
    }
  }

  receiveOptions.addEventListener("change", (event) => {
    if (event.target.name !== "receive-method") return;
    state.method = event.target.value;
    render();
  });

  amountFromInput.addEventListener("focus", () => {
    amountFromInput.value = state.amountFrom ? String(state.amountFrom).replace(".", lang === "en" ? "." : ",") : "";
  });
  amountFromInput.addEventListener("input", () => {
    state.requested = state.amountFrom = parseAmount(amountFromInput.value);
    recalculate();
    updateBotLink();
  });
  amountFromInput.addEventListener("blur", () => {
    amountFromInput.value = format(state.amountFrom, currency(state.from).decimals);
  });

  currencyFromButton.addEventListener("click", () => toggleList(currencyFromList, currencyFromButton));
  currencyToButton.addEventListener("click", () => toggleList(currencyToList, currencyToButton));
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#calculator .currency-select, #calculator .currency-list")) closeLists();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeLists();
  });

  swapButton.addEventListener("click", () => {
    if (swapButton.disabled) return;
    const result = quote(state.requested, state.from, state.to, state.method);
    setPair(state.to, state.from, result && !result.below ? result.value : currency(state.to).defaultAmount);
  });

  render();
  loadRates();
})();
