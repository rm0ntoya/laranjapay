import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { track } from "@/lib/analytics/client";
import Navbar from "@/landing/sections/Navbar";
import Hero from "@/landing/sections/Hero";
import WhatsInside from "@/landing/sections/WhatsInside";
import FeatureBento from "@/landing/sections/FeatureBento";
import Testimonials from "@/landing/sections/Testimonials";
import Showcase from "@/landing/sections/Showcase";
import GetStarted from "@/landing/sections/GetStarted";
import FeeComparison from "@/landing/sections/FeeComparison";
import Jester from "@/landing/sections/Jester";
import Partnership from "@/landing/sections/Partnership";
import BoldStatement from "@/landing/sections/BoldStatement";
import FinalCTA from "@/landing/sections/FinalCTA";
import Footer from "@/landing/sections/Footer";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LaranjaPay — Gateway de pagamentos PIX com taxa única de R$ 0,50" },
      {
        name: "description",
        content:
          "Receba e envie PIX com taxa única de R$ 0,50, liquidação instantânea, bots de Telegram, saques protegidos e API de revenda. Crie sua conta grátis.",
      },
      { property: "og:title", content: "LaranjaPay — Gateway de pagamentos PIX" },
      {
        property: "og:description",
        content:
          "Taxa única de R$ 0,50 por PIX, liquidação instantânea, bots de Telegram e API pronta para escalar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@laranjapay" },
      {
        name: "twitter:title",
        content: "LaranjaPay — Gateway de pagamentos PIX com taxa única de R$ 0,50",
      },
      {
        name: "twitter:description",
        content:
          "Receba e envie PIX com taxa única de R$ 0,50, liquidação instantânea, bots de Telegram e API de revenda.",
      },
      { property: "og:image", content: "https://www.laranja.site/apple-touch-icon.png" },
      { name: "twitter:image", content: "https://www.laranja.site/apple-touch-icon.png" },
    ],
  }),
  component: Index,
});

function Index() {
  // Topo do funil. Guarda a origem da visita para que a queda entre landing e
  // cadastro possa ser lida por campanha, e não só no agregado.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    track({
      name: "landing_view",
      params: {
        utm_source: q.get("utm_source") ?? undefined,
        utm_medium: q.get("utm_medium") ?? undefined,
        utm_campaign: q.get("utm_campaign") ?? undefined,
        ref: q.get("ref") ?? undefined,
      },
    });
  }, []);

  return (
    <main className="lp-cinematic min-h-screen bg-[#050505]">
      <Navbar />
      <Hero />
      <WhatsInside />
      <FeatureBento />
      <Testimonials />
      <Showcase />
      <GetStarted />
      <FeeComparison />
      <Jester />
      <Partnership />
      <BoldStatement />
      <FinalCTA />
      <Footer />
    </main>
  );
}
