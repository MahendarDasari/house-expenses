"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Button, Card, Icon } from "./ui";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Chrome fires this once per page load, possibly before React mounts, so catch it globally.
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }
}

function useInstall() {
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  useEffect(() => {
    const update = () => {
      setCanPrompt(Boolean(deferred));
      setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    };
    update();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    listeners.forEach((l) => l());
  };
  return { canPrompt, installed, isIos, install };
}

/** "Install app" card for Settings: a home-screen icon that opens full screen, no Play Store needed. */
export function InstallCard() {
  const { t } = useI18n();
  const { canPrompt, installed, isIos, install } = useInstall();
  if (installed) return null;
  return (
    <Card className="mt-4 flex items-center gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-xl text-white">🏠</div>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{t("Install as an app")}</p>
        <p className="text-ink-soft">
          {canPrompt
            ? t("Adds an icon to your home screen. Opens full screen, like any app.")
            : isIos
              ? t("In Safari tap Share, then Add to Home Screen.")
              : t("In Chrome tap ⋮ (top right), then Install app or Add to Home screen.")}
        </p>
      </div>
      {canPrompt && (
        <Button onClick={install}>
          <Icon name="download" className="h-4 w-4" /> {t("Install")}
        </Button>
      )}
    </Card>
  );
}
