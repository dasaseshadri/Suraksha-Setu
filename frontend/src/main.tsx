import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/noto-sans-telugu';
import '@fontsource-variable/noto-sans';
import '@fontsource-variable/anek-telugu/standard.css';
import './styles/index.css';
import './styles/app.css';
import './styles/screens.css';
import './styles/live.css';
import './styles/volunteer.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
