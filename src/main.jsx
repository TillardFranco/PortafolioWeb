import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import App from '@/App';
import '@/index.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { AgentBuildProvider } from '@/components/agents/AgentBuildProvider';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
      <LanguageProvider>
        <AgentBuildProvider>
          <App />
        </AgentBuildProvider>
      </LanguageProvider>
    </ThemeProvider>
  </React.StrictMode>
);
