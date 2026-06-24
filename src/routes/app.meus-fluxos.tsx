import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/app/meus-fluxos")({ component: () => <Outlet /> });
