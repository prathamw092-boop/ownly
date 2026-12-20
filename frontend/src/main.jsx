import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import ConsoleRouter from './pages/ConsoleRouter.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ConsoleRouter />
  </StrictMode>
);
