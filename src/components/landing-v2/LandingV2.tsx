"use client";

import { Navbar } from "./Navbar";
import { Hero } from "./Hero";
import { TrustMarquee } from "./TrustMarquee";
import { FeaturesBento } from "./FeaturesBento";
import { ProductShowcase } from "./ProductShowcase";
import { HowItWorks } from "./HowItWorks";
import { TelegramSection } from "./TelegramSection";
import { ApiSection } from "./ApiSection";
import { SecuritySection } from "./SecuritySection";
import { FeeSimulator } from "./FeeSimulator";
import { FaqIntegrations, FAQ_ITEMS } from "./FaqIntegrations";
import { FinalCta } from "./FinalCta";
import { Footer } from "./Footer";

const JSON_LD = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "LaranjaPay",
    url: "https://www.laranja.site",
    logo: "https://www.laranja.site/apple-touch-icon.png",
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  },
]);

export function LandingV2() {
  return (
    <div id="top" className="bg-[var(--lp2-bg)] text-[var(--lp2-text)] antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      <Navbar />
      <main>
        <Hero />
        <TrustMarquee />
        <div className="lp2-cv"><FeaturesBento /></div>
        <div className="lp2-cv"><ProductShowcase /></div>
        <div className="lp2-cv"><HowItWorks /></div>
        <div className="lp2-cv"><TelegramSection /></div>
        <div className="lp2-cv"><ApiSection /></div>
        <div className="lp2-cv"><SecuritySection /></div>
        <div className="lp2-cv"><FeeSimulator /></div>
        <div className="lp2-cv"><FaqIntegrations /></div>
        <div className="lp2-cv"><FinalCta /></div>
      </main>
      <Footer />
    </div>
  );
}
