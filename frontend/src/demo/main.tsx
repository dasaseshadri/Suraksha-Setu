import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/noto-sans-telugu';
import '@fontsource-variable/noto-sans';
import '@fontsource-variable/anek-telugu/standard.css';
import '../index.css';
import './demo.css';
import './screens.css';
import { DemoApp } from './DemoApp';

createRoot(document.getElementById('root')!).render(<StrictMode><DemoApp /></StrictMode>);
