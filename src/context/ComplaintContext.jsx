import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { detectCategory, calculatePriorityScore, scoreToPriority } from "../utils/ai";
import { apiRequest } from "../utils/api";
import { useAuth } from "./AuthContext";

const ComplaintContext = createContext(null);
const NOTIFICATION_KEY = "cr-notifications";
const POLL_INTERVAL_MS = 15000;

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage failures
  }
}

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function safeJsonParse(raw, fallback) {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function ComplaintProvider({ children }) {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  const [notifications, setNotifications] = useState(() => {
    const parsed = safeJsonParse(safeStorageGet(NOTIFICATION_KEY), []);
    return Array.isArray(parsed) ? parsed : [];
  });

  const fetchComplaints = useCallback(async ({ silent = false } = {}) => {
    if (!user?.id) {
      setComplaints([]);
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    try {
      const data = await apiRequest("/api/complaints");
      setComplaints(Array.isArray(data?.complaints) ? data.complaints : []);
    } catch (err) {
      console.error("Failed to fetch complaints:", err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setComplaints([]);
      setNotifications([]);
      safeStorageRemove(NOTIFICATION_KEY);
      setLoading(false);
      return undefined;
    }

    fetchComplaints();

    const intervalId = setInterval(() => {
      fetchComplaints({ silent: true });
    }, POLL_INTERVAL_MS);

    const handleFocus = () => fetchComplaints({ silent: true });
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [user?.id, fetchComplaints]);

  useEffect(() => {
    if (!user?.id) return;
    safeStorageSet(NOTIFICATION_KEY, JSON.stringify(notifications));
  }, [notifications, user?.id]);

  const pushNotification = (message, type = "info") => {
    const item = { id: createId(), message, type, createdAt: Date.now(), read: false };
    setNotifications((prev) => [item, ...prev].slice(0, 25));
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== item.id || n.read));
    }, 15000);
  };

  const markNotificationRead = (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const addComplaint = async (payload) => {
    if (!user?.id) {
      throw new Error("You must be signed in to submit a complaint.");
    }

    const title = String(payload.title || "").trim();
    const description = String(payload.description || "").trim();
    const specificLocation = String(payload.specificLocation || "").trim();

    if (!title || title.length > 200) {
      throw new Error("Title must be between 1 and 200 characters.");
    }
    if (!description || description.length > 5000) {
      throw new Error("Description must be between 1 and 5000 characters.");
    }
    if (!specificLocation || specificLocation.length > 200) {
      throw new Error("Specific location must be between 1 and 200 characters.");
    }

    const data = await apiRequest("/api/complaints", {
      method: "POST",
      body: {
        title,
        description,
        locationType: payload.locationType,
        specificLocation,
        image: payload.image || "",
      },
    });

    if (data?.complaint) {
      setComplaints((prev) => [data.complaint, ...prev]);
      pushNotification(`New complaint submitted: ${data.complaint.title}`, "info");
    }
  };

  const replaceComplaint = (updated) => {
    if (!updated) return;
    setComplaints((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const updateStatus = async (id, status) => {
    const data = await apiRequest(`/api/complaints/${id}/status`, {
      method: "PATCH",
      body: { status },
    });
    if (data?.complaint) {
      replaceComplaint(data.complaint);
      if (status === "Resolved") {
        pushNotification(`Complaint resolved: ${data.complaint.title}`, "success");
      }
    }
  };

  const assignComplaint = async (id, assignedTo) => {
    const data = await apiRequest(`/api/complaints/${id}/assign`, {
      method: "PATCH",
      body: { assignedTo },
    });
    replaceComplaint(data?.complaint);
  };

  const setResolutionProof = async (id, proof) => {
    const data = await apiRequest(`/api/complaints/${id}/proof`, {
      method: "PATCH",
      body: { resolutionProof: proof },
    });
    replaceComplaint(data?.complaint);
  };

  const escalateComplaint = async (id) => {
    const target = complaints.find((c) => c.id === id);
    if (!target || target.escalated || target.status === "Closed") return;

    const data = await apiRequest(`/api/complaints/${id}/escalate`, {
      method: "PATCH",
    });
    if (data?.complaint) {
      pushNotification(`Escalated: ${data.complaint.title}`, "alert");
      replaceComplaint(data.complaint);
    }
  };

  const forceCloseComplaint = async (id) => {
    const target = complaints.find((c) => c.id === id);
    if (!target || target.status === "Closed") return;

    const data = await apiRequest(`/api/complaints/${id}/close`, {
      method: "PATCH",
    });
    replaceComplaint(data?.complaint);
  };

  const value = useMemo(
    () => ({
      complaints,
      notifications,
      loading,
      addComplaint,
      updateStatus,
      assignComplaint,
      escalateComplaint,
      forceCloseComplaint,
      setResolutionProof,
      markNotificationRead,
      detectCategory,
      calculatePriorityScore,
      scoreToPriority,
    }),
    [complaints, notifications, loading]
  );

  return <ComplaintContext.Provider value={value}>{children}</ComplaintContext.Provider>;
}

export function useComplaints() {
  return useContext(ComplaintContext);
}
