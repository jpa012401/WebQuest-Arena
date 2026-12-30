import { useEffect } from 'react';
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

function useSoundUnlock() {
  useEffect(() => {
    document.addEventListener('pointerdown', sound.unlock, { once: true });
    document.addEventListener('keydown', sound.unlock, { once: true });
    return () => {
      document.removeEventListener('pointerdown', sound.unlock);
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
        <Routes>
          <Route path="/" element={<JoinPage />} />
          <Route element={<PlayerLayout />}>
            <Route path="/lobby" element={<LobbyPage />} />
            <Route path="/play" element={<PlayPage />} />
          </Route>
          <Route path="/review" element={<ReviewPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
