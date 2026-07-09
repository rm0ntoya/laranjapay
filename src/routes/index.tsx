import { createFileRoute } from "@tanstack/react-router";
import { LandingV2 } from "@/components/landing-v2/LandingV2";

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
  return <LandingV2 />;
}
