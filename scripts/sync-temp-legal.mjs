import { readFileSync, writeFileSync } from "node:fs";

const docs = [
  ["terms", "Условия пользования", "Terms and Conditions"],
  ["privacy", "Политика конфиденциальности", "Privacy Policy"],
  ["cookies", "Политика использования файлов cookie", "Cookie Policy"],
];

function extract(source) {
  const h1 = source.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] || "";
  const beforeNav = source.match(/<h1>[\s\S]*?<\/h1>([\s\S]*?)<nav(?:\s[^>]*)?>/)?.[1] || "";
  const paragraphs = [...beforeNav.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  const toc = source.match(/<nav(?:\s[^>]*)?>[\s\S]*?<ol>([\s\S]*?)<\/ol>[\s\S]*?<\/nav>/)?.[1] || "";
  const tocItems = toc.replace(/href="#section-(\d+)"/g, 'href="#LANG-$1"');
  const sections = [...source.matchAll(/<section id="section-(\d+)">([\s\S]*?)<\/section>/g)].map(([, number, body]) => {
    const heading = (body.match(/<h2>([\s\S]*?)<\/h2>/)?.[1] || "").replace(/^\d+\.\s*/, "");
    const content = body.replace(/<h2>[\s\S]*?<\/h2>/, "").trim();
    return `<section class="doc__section" id="LANG-${number}">\n  <h2><span class="doc__h-num">${number}</span>${heading}</h2>\n  ${content.replace(/\n/g, "\n  ")}\n</section>`;
  });
  return { h1, effective: paragraphs.shift() || "", intro: paragraphs, tocItems, sections };
}

function documentBlock(lang, data, ariaLabel) {
  const toc = data.tocItems.replaceAll("LANG", lang);
  const sections = data.sections.join("\n").replaceAll("LANG", lang);
  const intro = data.intro.length ? `<div class="doc__intro">\n${data.intro.map((p) => `  <p>${p}</p>`).join("\n")}\n</div>` : "";
  return `<div class="doc" data-lang-doc="${lang}" lang="${lang}"${lang === "en" ? " hidden" : ""}>
  <header class="doc__head">
    <h1 class="doc__title">${data.h1}</h1>
    <p class="doc__meta">${data.effective}</p>
  </header>
  <div class="doc__layout">
    <details class="doc__toc" open>
      <summary>${lang === "ru" ? "Содержание" : "Contents"}</summary>
      <nav aria-label="${ariaLabel}"><ol>${toc}</ol></nav>
    </details>
    <article class="doc__body">${intro}
${sections}
    </article>
  </div>
</div>`;
}

for (const [slug] of docs) {
  const target = readFileSync(`${slug}.html`, "utf8");
  const head = target.slice(0, target.indexOf('<main class="container doc-page">'));
  const footer = target.slice(target.indexOf('<footer class="site-footer">'));
  const ru = extract(readFileSync(`temp/ex88-${slug === "cookies" ? "cookie" : slug}-ru.html`, "utf8"));
  const en = extract(readFileSync(`temp/ex88-${slug === "cookies" ? "cookie" : slug}-en.html`, "utf8"));
  const tabs = target.match(/<main class="container doc-page">[\s\S]*?<nav class="doc-tabs"[\s\S]*?<\/nav>/)?.[0] || '<main class="container doc-page">';
  const body = `${tabs}\n${documentBlock("ru", ru, "Содержание")}\n${documentBlock("en", en, "Contents")}\n  </main>\n\n`;
  writeFileSync(`${slug}.html`, `${head}${body}${footer}`);
}
