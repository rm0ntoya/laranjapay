import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/LandingPage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LaranjaPay — Gateway de pagamentos PIX com taxa única" },
      {
        name: "description",
        content:
          "Receba e envie PIX com liquidação instantânea, QR Code, saques protegidos e API de revenda. Crie sua conta grátis na LaranjaPay.",
      },
      { property: "og:title", content: "LaranjaPay — Gateway de pagamentos PIX" },
      {
        property: "og:description",
        content:
          "Carteira custodial, cobrança com QR Code, saques com chave de segurança e API de revenda. Tudo em um painel claro.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Index,
});

function Index() {
  return <LandingPage />;
}
