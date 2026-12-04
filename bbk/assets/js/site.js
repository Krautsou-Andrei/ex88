(() => {
  const themeToggle = document.querySelector("#theme-toggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    });
  }

  const burger = document.querySelector("#burger");
  if (burger) {
    burger.addEventListener("click", () => {
      const nav = document.querySelector("header nav");
      if (!nav) return;
      const isOpen = nav.style.display === "flex";
      nav.style.display = isOpen ? "none" : "flex";
      burger.setAttribute("aria-expanded", String(!isOpen));
    });
  }

  const copyButton = document.querySelector("#office-copy");
  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const address = copyButton.dataset.address || "";
      try {
        await navigator.clipboard.writeText(address);
        const status = document.querySelector("#office-copy-status");
        if (status) status.textContent = document.documentElement.lang === "ru" ? "Адрес скопирован" : "Address copied";
      } catch {
        // Clipboard access is optional; the address remains visible for manual copying.
      }
    });
  }
})();
