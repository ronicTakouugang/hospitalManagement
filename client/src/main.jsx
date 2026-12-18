import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { FournisseurMessages } from './contexte/Messages.jsx';
import { FournisseurSession } from './contexte/Session.jsx';
import App from './App.jsx';
import '@fontsource-variable/inter';
import './index.css';

createRoot(document.getElementById('racine')).render(
  <StrictMode>
    <BrowserRouter>
      <FournisseurMessages>
        <FournisseurSession>
          <App />
        </FournisseurSession>
      </FournisseurMessages>
    </BrowserRouter>
  </StrictMode>,
);
