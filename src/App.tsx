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
import { ProfilePage } from "./pages/ProfilePage";
import { ClientsPage } from "./pages/ClientsPage";
import { ProfileProvider } from "./lib/profile";

import { LanguageRouteDefault } from "./components/LanguageRouteDefault";
import { DbStatusBanner } from "./components/DbStatusBanner";

export default function App() {
  return (
    <LanguageProvider>
      <ProfileProvider>
      <LanguageRouteDefault />
      <Layout>
        <DbStatusBanner />
        <Routes>
          <Route path="/" element={<FairsPage />} />
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/levent" element={<ProfilePage profile="levent" />} />
          <Route path="/rana" element={<ProfilePage profile="rana" />} />
          <Route path="/amir" element={<ProfilePage profile="amir" />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/fair/:fairId" element={<FairPage />} />
          <Route path="/fair/:fairId/catalog" element={<CatalogPage />} />
          <Route path="/fair/:fairId/reports" element={<ReportsPage />} />
          <Route path="/fair/:fairId/client/new" element={<ClientFormPage />} />
          <Route path="/fair/:fairId/client/:clientId" element={<ClientPage />} />
          <Route path="/fair/:fairId/client/:clientId/edit" element={<ClientFormPage />} />
        </Routes>
      </Layout>
      </ProfileProvider>
    </LanguageProvider>
  );
}
