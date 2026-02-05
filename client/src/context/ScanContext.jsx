import { createContext, useContext } from 'react';
import { useScanData } from '../hooks/useScanData';

const ScanContext = createContext(null);

export function ScanProvider({ children }) {
  const scanData = useScanData();

  return (
    <ScanContext.Provider value={scanData}>
      {children}
    </ScanContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useScan() {
  const context = useContext(ScanContext);
  if (!context) {
    throw new Error('useScan must be used within a ScanProvider');
  }
  return context;
}

export default ScanContext;
