import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchCurrentTeacher, loginTeacher, registerTeacher } from '../api/authApi.js';
import { clearTeacherToken, getTeacherToken, setTeacherToken } from '../utils/storage.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadTeacher = useCallback(async () => {
    const token = getTeacherToken();
    if (!token) {
      setTeacher(null);
      setLoading(false);
      return;
    }

    try {
      const data = await fetchCurrentTeacher();
      setTeacher(data.teacher);
    } catch {
      clearTeacherToken();
      setTeacher(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeacher();
  }, [loadTeacher]);

  const login = useCallback(async (credentials) => {
    const data = await loginTeacher(credentials);
    setTeacherToken(data.token);
    setTeacher(data.teacher);
    return data.teacher;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerTeacher(payload);
    setTeacherToken(data.token);
    setTeacher(data.teacher);
    return data.teacher;
  }, []);

  const logout = useCallback(() => {
    clearTeacherToken();
    setTeacher(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        teacher,
        loading,
        isAuthenticated: Boolean(teacher),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
