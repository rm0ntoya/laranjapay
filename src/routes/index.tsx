import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { track } from "@/lib/analytics/client";
import LandingPage from "@/landing/redesign/LandingPage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LaranjaPay — Seu negócio. Seu próximo nível." },
      {
        name: "description",
        content:
          "Pix, cartão, boleto e automações em uma plataforma. Conecte seus pagamentos, acompanhe sua operação e dê o próximo passo com LaranjaPay.",
      },
      { property: "og:title", content: "LaranjaPay — Gateway de pagamentos PIX" },
      {
        property: "og:description",
        content:
          "Pagamentos, gestão e automações para acompanhar o ritmo do seu negócio. Conheça a LaranjaPay.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@laranjapay" },
      {
        name: "twitter:title",
        content: "LaranjaPay — Seu negócio. Seu próximo nível.",
      },
      {
        name: "twitter:description",
        content:
          "Receba com Pix, cartão e boleto. Automatize sua operação com a API e as integrações da LaranjaPay.",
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

  return <LandingPage />;
}
