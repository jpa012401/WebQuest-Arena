import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { Message } from './components/Message.tsx';
import { Stars } from './components/Stars.tsx';
import { ToastProvider } from './components/Toast.tsx';
import { announcerProps } from './lib/announce.ts';
import { sound } from './lib/sound.ts';
import { JoinPage } from './pages/JoinPage.tsx';
import { LobbyPage } from './pages/LobbyPage.tsx';
import { PlayPage } from './pages/PlayPage.tsx';
import { PlayerLayout } from './pages/PlayerLayout.tsx';
import { ReviewPage } from './pages/ReviewPage.tsx';

// Students never open these, so their phones never download them.
const HostLoginPage = lazy(async () => ({ default: (await import('./pages/HostLoginPage.tsx')).HostLoginPage }));
const RequireHost = lazy(async () => ({ default: (await import('./pages/RequireHost.tsx')).RequireHost }));
const HostPage = lazy(async () => ({ default: (await import('./pages/HostPage.tsx')).HostPage }));
const AnalyticsPage = lazy(async () => ({ default: (await import('./pages/AnalyticsPage.tsx')).AnalyticsPage }));
const QuestionsPage = lazy(async () => ({ default: (await import('./pages/QuestionsPage.tsx')).QuestionsPage }));

function useSoundUnlock() {
  useEffect(() => {
    // Every time, not once: phones stop the sound when they lock.
    document.addEventListener('click', sound.unlock);
    document.addEventListener('keydown', sound.unlock);
    return () => {
      document.removeEventListener('click', sound.unlock);
      document.removeEventListener('keydown', sound.unlock);
    };
  }, []);
}

const NotFound = () => (
  <Message title="PAGE NOT FOUND">
    <p>There is nothing at this address.</p>
    <Link to="/" className="text-green-400 underline">
      Go to the join page
    </Link>
  </Message>
);

export function App() {
  useSoundUnlock();
  return (
    <ToastProvider>
      <Stars />
      <div {...announcerProps} />
      <BrowserRouter>
        <Suspense fallback={<Message title="LOADING..." />}>
          <Routes>
            <Route path="/" element={<JoinPage />} />
            <Route element={<PlayerLayout />}>
              <Route path="/lobby" element={<LobbyPage />} />
              <Route path="/play" element={<PlayPage />} />
            </Route>
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/host/login" element={<HostLoginPage />} />
            <Route element={<RequireHost />}>
              <Route path="/host" element={<HostPage />} />
              <Route path="/host/analytics" element={<AnalyticsPage />} />
              <Route path="/host/questions" element={<QuestionsPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ToastProvider>
  );
}
