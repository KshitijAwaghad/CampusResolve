import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { analyzeComplaintWithAI, detectCategory, calculatePriorityScore, deriveBuilding, scoreToPriority } from "../utils/ai";
import { supabase } from "../utils/supabaseClient";
import { useAuth } from "./AuthContext";

const ComplaintContext = createContext(null);
const NOTIFICATION_KEY = "cr-notifications";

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

function createTimelineEntry(label) {
  return { label, at: Date.now() };
}

function safeJsonParse(raw, fallback) {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function mapToCamelCase(item) {
  const parsedTimeline =
    typeof item.timeline === "string" ? safeJsonParse(item.timeline, []) : item.timeline || [];

  return {
    ...item,
    locationType: item.location_type,
    specificLocation: item.specific_location,
    priorityScore: item.priority_score,
    assignedTo: item.assigned_to,
    createdBy: item.created_by,
    createdByEmail: item.created_by_email,
    createdByUserId: item.created_by_user_id,
    createdAt: item.created_at,
    resolutionProof: item.resolution_proof,
    timeline: Array.isArray(parsedTimeline) ? parsedTimeline : [],
  };
}

export function ComplaintProvider({ children }) {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  const [notifications, setNotifications] = useState(() => {
    const parsed = safeJsonParse(safeStorageGet(NOTIFICATION_KEY), []);
    return Array.isArray(parsed) ? parsed : [];
  });

  const fetchComplaints = async () => {
    if (!user?.id) {
      setComplaints([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from("complaints")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setComplaints(data.map(mapToCamelCase));
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!user?.id) {
      setComplaints([]);
      setNotifications([]);
      safeStorageRemove(NOTIFICATION_KEY);
      setLoading(false);
      return undefined;
    }

    fetchComplaints();

    const channel = supabase
      .channel(`complaints-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "complaints" }, () => {
        fetchComplaints();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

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

    let aiCategory = "Building";
    let score = 10;

    try {
      const aiResult = await analyzeComplaintWithAI(description, payload.locationType);
      aiCategory = aiResult.category;
      score = aiResult.score;
    } catch (e) {
      console.error("AI Analysis failed:", e);
    }

    const priority = scoreToPriority(score);
    const timeline = [createTimelineEntry("Submitted")];

    const { data, error } = await supabase
      .from("complaints")
      .insert([
        {
          title,
          description,
          category: aiCategory,
          location_type: payload.locationType,
          specific_location: specificLocation,
          building: deriveBuilding(payload.locationType, specificLocation),
          priority,
          priority_score: score,
          status: "Submitted",
          created_by: payload.createdBy || "Student",
          created_by_email: user.email || "",
          created_by_user_id: user.id,
          timeline,
          image: payload.image || "",
          resolution_proof: "",
        },
      ])
      .select()
      .single();

    if (error) {
      throw error;
    }

    if (data) {
      setComplaints((prev) => [mapToCamelCase(data), ...prev]);
      pushNotification(`New complaint submitted: ${data.title}`, "info");
    }
  };

  const updateStatus = async (id, status) => {
    const target = complaints.find((c) => c.id === id);
    if (!target) return;

    const newTimeline = [...target.timeline, createTimelineEntry(status)];

    const { data, error } = await supabase
      .from("complaints")
      .update({ status, timeline: newTimeline })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (data) {
      setComplaints((prev) => prev.map((item) => (item.id === id ? mapToCamelCase(data) : item)));
      if (status === "Resolved") {
        pushNotification(`Complaint resolved: ${data.title}`, "success");
      }
    }
  };

  const assignComplaint = async (id, assignedTo) => {
    const target = complaints.find((c) => c.id === id);
    if (!target) return;

    const newTimeline = [...target.timeline, createTimelineEntry("Assigned")];
    const nextStatus = target.status === "Submitted" ? "Assigned" : target.status;

    const { data, error } = await supabase
      .from("complaints")
      .update({ assigned_to: assignedTo, status: nextStatus, timeline: newTimeline })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (data) {
      setComplaints((prev) => prev.map((item) => (item.id === id ? mapToCamelCase(data) : item)));
    }
  };

  const setResolutionProof = async (id, proof) => {
    const { data, error } = await supabase
      .from("complaints")
      .update({ resolution_proof: proof })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (data) {
      setComplaints((prev) => prev.map((item) => (item.id === id ? mapToCamelCase(data) : item)));
    }
  };

  const escalateComplaint = async (id) => {
    const target = complaints.find((c) => c.id === id);
    if (!target || target.escalated || target.status === "Closed") return;

    const newTimeline = [...target.timeline, createTimelineEntry("Escalated")];

    const { data, error } = await supabase
      .from("complaints")
      .update({ status: "Escalated", escalated: true, timeline: newTimeline })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (data) {
      pushNotification(`Escalated: ${data.title}`, "alert");
      setComplaints((prev) => prev.map((item) => (item.id === id ? mapToCamelCase(data) : item)));
    }
  };

  const forceCloseComplaint = async (id) => {
    const target = complaints.find((c) => c.id === id);
    if (!target || target.status === "Closed") return;

    const newTimeline = [...target.timeline, createTimelineEntry("Closed")];

    const { data, error } = await supabase
      .from("complaints")
      .update({ status: "Closed", timeline: newTimeline })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (data) {
      setComplaints((prev) => prev.map((item) => (item.id === id ? mapToCamelCase(data) : item)));
    }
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
