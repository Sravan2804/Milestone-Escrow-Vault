import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { WagmiProvider } from 'wagmi';
import { AppShell } from './components/layout/AppShell';
import { ToastProvider } from './components/shared/ToastProvider';
import { wagmiConfig } from './lib/wagmi';
import { CreateEscrowPage } from './pages/CreateEscrowPage';
import { DashboardPage } from './pages/DashboardPage';
import { EscrowDetailPage } from './pages/EscrowDetailPage';
import { GuidePage } from './pages/GuidePage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <HashRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/create" element={<CreateEscrowPage />} />
                <Route path="/escrow/:id" element={<EscrowDetailPage />} />
                <Route path="/guide" element={<GuidePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AppShell>
          </HashRouter>
        </ToastProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
