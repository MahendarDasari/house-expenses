import { AppRoot } from "@/components/AppRoot";
import { I18nProvider } from "@/lib/i18n";

export default function Page() {
  return (
    <I18nProvider>
      <AppRoot />
    </I18nProvider>
  );
}
