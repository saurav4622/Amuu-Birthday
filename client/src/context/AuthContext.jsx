import axios from 'axios';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiUrl } from '../api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const verifySession = useCallback(async (token) => {
    try {
      const response = await axios.post(apiUrl('/api/auth/verify-session'), { token });
      
      if (response.data.success) {
        setUser({ email: response.data.email, token });
      } else {
        localStorage.removeItem('authToken');
        setUser(null);
      } 

    } catch (error) {
      localStorage.removeItem('authToken');
      setUser(null);
      console.error('Session verification failed:', error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    if (token) {
      verifySession(token);
    } else {
      setLoading(false);
    }
  }, [verifySession]);

  const login = async (email, otp) => {
    try {
      const response = await axios.post(apiUrl('/api/auth/verify-otp'), { email, otp });
      if (response.data.success) {
        localStorage.setItem('authToken', response.data.token);
        setUser({ email: response.data.email, token: response.data.token });
        return { success: true };
      }
      return { success: false, message: response.data.message };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || (
          error.request
            ? 'Unable to reach the login server. Please check that it is running and try again.'
            : 'Login failed. Please try again.'
        ),
      };
    }
  };

  const logout = async () => {
    const token = localStorage.getItem('authToken');
    if (token) {
      try {
        await axios.post(apiUrl('/api/auth/logout'), { token });
      } catch (error) {
        console.error('Logout error:', error);
      }
    }
    // 5. REPAIR: Explicit logout is the only way to actually clear the session now.
    localStorage.removeItem('authToken');
    setUser(null);
  };

  const requestOTP = async (email) => {
    try {
      const response = await axios.post(apiUrl('/api/auth/request-otp'), { email });
      return response.data;
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || (
          error.request
            ? 'Unable to reach the login server. Please check that it is running and try again.'
            : 'Failed to send OTP. Please try again.'
        ),
      };
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, requestOTP, loading }}>
      {children}
    </AuthContext.Provider>
  );
};