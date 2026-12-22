import "@fontsource-variable/sofia-sans/wght.css";
import "@fontsource-variable/sofia-sans-extra-condensed/wght.css";
import "react-grid-layout/css/styles.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary
      fallback={(retry) => (
        <main className="crash">
          <h1>Bir şey ters gitti.</h1>
          <p>Kutuların duruyor. Sayfayı yeniden açmayı dene.</p>
          <button className="btn primary" onClick={retry}>Yeniden dene</button>
        </main>
      )}
    >
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
