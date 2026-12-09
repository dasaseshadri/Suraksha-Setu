import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-tammudu-2/600.css';
import '@fontsource/baloo-tammudu-2/700.css';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/600.css';
import '@fontsource/noto-sans-telugu/400.css';
import '@fontsource/noto-sans-telugu/600.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-nastaliq-urdu/400.css';
import '@fontsource/noto-nastaliq-urdu/600.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell } from './components/Shell';
import { AppProvider, useApp } from './state';
import { Chat } from './screens/Chat';
import { Documents } from './screens/Documents';
import { Families } from './screens/Families';
import { Home } from './screens/Home';

function Screen() {
  const { route } = useApp();
  switch (route.screen) {
    case 'chat':
      return <Chat />;
    case 'documents':
      return <Documents />;
    case 'families':
      return <Families />;
    default:
      return <Home />;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <Shell>
        <Screen />
      </Shell>
    </AppProvider>
  </StrictMode>,
);
