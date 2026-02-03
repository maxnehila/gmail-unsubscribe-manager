import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export function useGmailAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const status = await api.getAuthStatus();
      setIsAuthenticated(status.authenticated);
      setEmail(status.email);
    } catch (error) {
      console.error('Auth check failed:', error);
      setIsAuthenticated(false);
      setEmail(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();

    // Check for auth callback
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'success') {
      checkAuth();
      window.history.replaceState({}, '', '/');
    }
  }, [checkAuth]);

  const connect = async () => {
    try {
      const { authUrl } = await api.getAuthUrl();
      window.location.href = authUrl;
    } catch (error) {
      console.error('Failed to get auth URL:', error);
    }
  };

  const disconnect = async () => {
    try {
      await api.disconnect();
      setIsAuthenticated(false);
      setEmail(null);
    } catch (error) {
      console.error('Disconnect failed:', error);
    }
  };

  return {
    isAuthenticated,
    email,
    loading,
    connect,
    disconnect,
    checkAuth,
  };
}
