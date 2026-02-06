import { useCallback } from 'react';
import { useGmailAuth } from './hooks/useGmailAuth';
import { ScanProvider, useScan } from './context/ScanContext';
import { persistence } from './services/persistence';
import { Header } from './components/Header';
import { ConnectGmail } from './components/ConnectGmail';
import { Dashboard } from './components/dashboard';
import './App.css';

function AppContent() {
  const { isAuthenticated, email, loading, connect, disconnect } = useGmailAuth();
  const { isLoading: scanLoading } = useScan();

  // Handle disconnect with session end
  const handleDisconnect = useCallback(() => {
    persistence.endSession();
    disconnect();
  }, [disconnect]);

  // Not authenticated
  if (!isAuthenticated) {
    return (
      <div className="app">
        <Header email={null} onDisconnect={handleDisconnect} />
        <main className="main-content">
          <ConnectGmail onConnect={connect} loading={loading} />
        </main>
      </div>
    );
  }

  // Loading state
  if (scanLoading) {
    return (
      <div className="app">
        <Header email={email} onDisconnect={handleDisconnect} />
        <main className="main-content">
          <div className="loading-state">
            <div className="loading-spinner" />
            <h3>Loading...</h3>
          </div>
        </main>
      </div>
    );
  }

  // Main dashboard view
  return (
    <div className="app">
      <Header email={email} onDisconnect={handleDisconnect} />
      <Dashboard />
    </div>
  );
}

function App() {
  return (
    <ScanProvider>
      <AppContent />
    </ScanProvider>
  );
}

export default App;
