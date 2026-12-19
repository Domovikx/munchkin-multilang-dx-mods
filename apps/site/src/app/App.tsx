import { useEffect } from "react";
import * as stylex from "@stylexjs/stylex";
import { joinBaseUrl } from "@munchkin-multilang/ui/assets";
import { useSiteI18n } from "../shared/i18n/i18n";
import { Download } from "../widgets/download";
import { Faq } from "../widgets/faq";
import { Footer } from "../widgets/footer";
import { Header } from "../widgets/header";
import { Hero } from "../widgets/hero";
import { HowItWorks } from "../widgets/how-it-works";
import { Languages } from "../widgets/languages";
import { Screenshots } from "../widgets/screenshots";
import { styles } from "./App.styles";

export const ROOT = "App";

function setMeta(attribute: "name" | "property", key: string, content: string) {
  let meta = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`,
  );
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, key);
    document.head.append(meta);
  }
  meta.content = content;
}

export function App() {
  const { t, locale } = useSiteI18n();

  useEffect(() => {
    // Deep links (e.g. shared #faq/#download URLs) arrive before React renders
    // the sections, so the browser cannot jump on its own.
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    let cancelled = false;
    const targetId = decodeURIComponent(hash);
    const align = () => {
      if (cancelled) return;
      document.getElementById(targetId)?.scrollIntoView();
    };
    requestAnimationFrame(align);
    // Web fonts above the target shift section heights after the first paint
    // (the first render requests them only after mount), so re-anchor once
    // each font batch settles and deep links clear the sticky header.
    const onFontsDone = () => {
      if (!cancelled) requestAnimationFrame(align);
    };
    document.fonts?.addEventListener("loadingdone", onFontsDone);
    void document.fonts?.ready.then(onFontsDone);
    return () => {
      cancelled = true;
      document.fonts?.removeEventListener("loadingdone", onFontsDone);
    };
  }, []);

  useEffect(() => {
    const title = t(
      "Munchkin Multilang — unofficial multilingual fan translation for Munchkin Digital",
    );
    const description = t(
      "Free fan translation for Munchkin Digital: all 23 languages in game, 22 complete translations, no game files changed. Portable manager, releases and FAQ.",
    );
    document.title = title;
    setMeta("name", "description", description);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:locale", locale.replace("-", "_"));
    const image = new URL(
      joinBaseUrl(import.meta.env.BASE_URL, "og-image.jpg"),
      window.location.origin,
    ).href;
    setMeta("property", "og:image", image);
  }, [locale, t]);

  return (
    <div data-testid={ROOT} {...stylex.props(styles.root)}>
      <Header />
      <main id="main" {...stylex.props(styles.main)}>
        <Hero />
        <Download />
        <Languages />
        <Screenshots />
        <HowItWorks />
        <Faq />
      </main>
      <Footer />
    </div>
  );
}
