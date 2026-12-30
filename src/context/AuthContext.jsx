import { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "../utils/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const role = user?.role || "";
  const userName = user?.name || "";
  const userEmail = user?.email || "";

  useEffect(() => {
    let active = true;
    apiRequest("/api/auth/me")
      .then((data) => {
        if (active) setUser(data?.user || null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password },
    });
    setUser(data.user);
    return data;
  };

  const logout = async () => {
    try {
      localStorage.removeItem("cr-notifications");
    } catch {
      // Ignore storage errors
    }
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  };

  const registerUser = async ({ name, email, department = "", password }) => {
    if (typeof password !== "string" || password.length < 10) {
      throw new Error("Password must be at least 10 characters.");
    }
    const data = await apiRequest("/api/auth/register", {
      method: "POST",
      body: {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        department: department.trim(),
        password,
      },
    });
    return data.user;
  };

  const createManagedUser = async ({ name, email, role: nextRole, department = "", hostel = "", password }) => {
    const data = await apiRequest("/api/auth/managed-users", {
      method: "POST",
      body: {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: nextRole.toLowerCase(),
        department: department.trim(),
        hostel: hostel.trim(),
        password,
      },
    });
    return data.user;
  };

  const value = {
    user,
    role,
    userName,
    userEmail,
    loading,
    login,
    logout,
    registerUser,
    createManagedUser,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
