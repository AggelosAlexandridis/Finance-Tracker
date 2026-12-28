import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root';
import { ConfirmProvider } from './components/ConfirmDialog';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfirmProvider>
      <Root />
    </ConfirmProvider>
  </StrictMode>,
);
