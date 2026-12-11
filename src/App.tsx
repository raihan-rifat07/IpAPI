import { Footer } from "./components/layout/Footer";
import { Header } from "./components/layout/Header";
import { useHashRoute } from "./hooks/useHashRoute";
import { BatchPage } from "./pages/BatchPage";
import { CidrPage } from "./pages/CidrPage";
import { DocsPage } from "./pages/DocsPage";
import { HomePage } from "./pages/HomePage";

export function App() {
  const route = useHashRoute();

  return (
    <div className="app-shell">
      <Header route={route} />
      {route === "cidr" ? (
        <CidrPage />
      ) : route === "batch" ? (
        <BatchPage />
      ) : route === "docs" ? (
        <DocsPage />
      ) : (
        <HomePage />
      )}
      <Footer />
    </div>
  );
}
