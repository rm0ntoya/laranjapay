import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { registerWebPushFn, unregisterWebPushFn } from "@/lib/api/web-push.functions";
import { isStandalonePWA } from "@/lib/pwa";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

type Support = "unsupported" | "not-installed" | "ready" | "subscribed";

export function WebPushOptIn() {
  const [state, setState] = useState<Support>("unsupported");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hasApis = "serviceWorker" in navigator && "PushManager" in window;
    if (!hasApis) {
      setState("unsupported");
      return;
    }
    // isStandalonePWA cobre também o legado `navigator.standalone` do iOS — só com
    // display-mode, o iPhone instalado caía em "not-installed" e nunca via o botão.
    if (!isStandalonePWA()) {
      setState("not-installed");
      return;
    }
    navigator.serviceWorker
      .getRegistration("/sw.js")
      .then((registration) => registration?.pushManager.getSubscription() ?? null)
      .then((subscription) => setState(subscription ? "subscribed" : "ready"))
      .catch(() => setState("ready"));
  }, []);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setBusy(false);
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
      });
      const json = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await registerWebPushFn({ data: { endpoint: json.endpoint, keys: json.keys } });
      setState("subscribed");
    } finally {
      setBusy(false);
    }
  };

  if (state === "unsupported") return null;

  if (state === "not-installed") {
    return (
      <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
        Para receber notificações de PIX no iPhone, adicione a LaranjaPay à tela de início
        (Compartilhar → Adicionar à Tela de Início) e abra por lá.
      </div>
    );
  }

  if (state === "subscribed") {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm text-foreground">
        <BellRing className="h-4 w-4 text-lp-orange-deep" /> Notificações ativadas.
      </div>
    );
  }

  return (
    <button
      onClick={handleEnable}
      disabled={busy}
      className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
    >
      <BellRing className="h-4 w-4 text-lp-orange-deep" /> Ativar notificações
    </button>
  );
}
