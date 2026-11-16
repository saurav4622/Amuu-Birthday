import axios from 'axios';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiUrl } from '../api';

const ADMIN_TOKEN_KEY = 'adminToken';
const AdminAuthContext = createContext();

export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider');
  }
  return context;
};

export const AdminAuthProvider = ({ children }) => {
  const [isAdmin, setIsAdmin] = useState(false);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken(null);
    setIsAdmin(false);
  }, []);

  useEffect(() => {
    localStorage.removeItem('adminSession');
    const savedToken = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!savedToken) {
      setLoading(false);
      return;
    }

    axios.post(apiUrl('/api/admin/verify-session'), null, {
      headers: { Authorization: `Bearer ${savedToken}` },
    }).then(() => {
      setToken(savedToken);
      setIsAdmin(true);
    }).catch((error) => {
      clearSession();
      console.error('Admin session verification failed:', error.message);
    }).finally(() => {
      setLoading(false);
    });
  }, [clearSession]);

  const login = async (password) => {
    try {
      const response = await axios.post(apiUrl('/api/admin/login'), { password });
      localStorage.setItem(ADMIN_TOKEN_KEY, response.data.token);
      setToken(response.data.token);
      setIsAdmin(true);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Unable to reach the admin login server.',
      };
    }
  };

  const logout = async () => {
    if (token) {
      try {
        await axios.post(apiUrl('/api/admin/logout'), null, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (error) {
        console.error('Admin logout error:', error.message);
      }
    }
    clearSession();
    window.location.href = '/secret-admin/login';
  };

  return (
    <AdminAuthContext.Provider value={{ isAdmin, token, login, logout, loading }}>
      {children}
    </AdminAuthContext.Provider>
  );
};
