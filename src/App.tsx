import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LanguageProvider } from "./lib/i18n";
import { CatalogPage } from "./pages/CatalogPage";
import { ClientFormPage } from "./pages/ClientFormPage";
import { ClientPage } from "./pages/ClientPage";
import { FairPage } from "./pages/FairPage";
import { FairsPage } from "./pages/FairsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  return (
    <LanguageProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<FairsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/fair/:fairId" element={<FairPage />} />
          <Route path="/fair/:fairId/catalog" element={<CatalogPage />} />
          <Route path="/fair/:fairId/reports" element={<ReportsPage />} />
          <Route path="/fair/:fairId/client/new" element={<ClientFormPage />} />
          <Route path="/fair/:fairId/client/:clientId" element={<ClientPage />} />
          <Route path="/fair/:fairId/client/:clientId/edit" element={<ClientFormPage />} />
        </Routes>
      </Layout>
    </LanguageProvider>
  );
}
