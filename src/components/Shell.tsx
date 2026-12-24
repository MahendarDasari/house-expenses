"use client";
import { useRoute, go } from "./router";
import { useStore } from "./store";
import { cx, Icon } from "./ui";
import { Home } from "./screens/Home";
import { Entries } from "./screens/Entries";
import { BookIndex, BookPage } from "./screens/Book";
import { EntryForm } from "./screens/EntryForm";
import { Contractors } from "./screens/Contractors";
import { ContractorDetail } from "./screens/ContractorDetail";
import { Settings } from "./screens/Settings";
import { ShopDetail } from "./screens/ShopDetail";
import { Rates } from "./screens/Rates";
import { Dashboard } from "./screens/Dashboard";
import { PhasePlan } from "./screens/PhasePlan";
import { useI18n } from "@/lib/i18n";

export function Shell() {
  const route = useRoute();
  const { canWrite } = useStore();
  const { t } = useI18n();
  const p = route.path;

  let screen;
  if (p === "/add") screen = <EntryForm key={route.params.toString()} params={route.params} />;
  else if (p.startsWith("/entry/")) screen = <EntryForm key={p} id={p.slice(7)} params={route.params} />;
  else if (p === "/entries") screen = <Entries params={route.params} />;
  else if (p === "/book") screen = <BookIndex />;
  else if (p.startsWith("/book/")) screen = <BookPage key={p} kind={p.split("/")[2]} id={p.split("/")[3] ?? ""} />;
  else if (p === "/contractors") screen = <Contractors tab={route.params.get("tab")} />;
  else if (p.startsWith("/shop/")) screen = <ShopDetail key={p} id={p.slice(6)} />;
  else if (p === "/rates") screen = <Rates />;
  else if (p.startsWith("/contractor/")) screen = <ContractorDetail key={p} id={p.slice(12)} />;
  else if (p === "/dashboard") screen = <Dashboard />;
  else if (p === "/phases") screen = <PhasePlan />;
  else if (p === "/settings") screen = <Settings />;
  else screen = <Home />;

  const tab = p === "/" || p === "" ? "home" : p.startsWith("/entr") || p.startsWith("/book") ? "entries" : p.startsWith("/contractor") || p.startsWith("/shop") ? "contractors" : p === "/dashboard" || p === "/phases" ? "dashboard" : "";
  const hideNav = p === "/add" || p.startsWith("/entry/");

  return (
    <div className={cx("mx-auto min-h-dvh px-4 pb-28", p === "/dashboard" ? "max-w-5xl" : "max-w-3xl")}>
      {screen}
      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className="mx-auto grid max-w-3xl grid-cols-5 items-end">
            <NavItem icon="home" label={t("Home")} active={tab === "home"} onClick={() => go("/")} />
            <NavItem icon="list" label={t("Entries")} active={tab === "entries"} onClick={() => go("/entries")} />
            <div className="flex justify-center">
              {canWrite && (
                <div className="-mt-6 flex flex-col items-center">
                  <button
                    onClick={() => go("/add")}
                    aria-label={t("Add entry")}
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg ring-4 ring-page active:scale-95"
                  >
                    <Icon name="plus" className="h-7 w-7" />
                  </button>
                  <button
                    onClick={() => go("/add", { voice: "1" })}
                    className="mb-1 mt-0.5 flex items-center gap-0.5 text-[11px] font-medium text-brand"
                    aria-label={t("Add by voice")}
                  >
                    <Icon name="mic" className="h-3.5 w-3.5" /> {t("Speak")}
                  </button>
                </div>
              )}
            </div>
            <NavItem icon="users" label={t("Contractors")} active={tab === "contractors"} onClick={() => go("/contractors")} />
            <NavItem icon="chart" label={t("Dashboard")} active={tab === "dashboard"} onClick={() => go("/dashboard")} />
          </div>
        </nav>
      )}
    </div>
  );
}

function NavItem({ icon, label, active, onClick }: { icon: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cx("flex min-w-0 flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-brand" : "text-ink-soft")}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={icon} className="h-6 w-6" />
      {label}
    </button>
  );
}
