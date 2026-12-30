import { supabase } from "./supabaseClient";

export const CATEGORIES = [
  "Electrical", "Network", "Classroom", "Security", "Laboratory",
  "Hostel", "Library", "Washroom", "Building",
];

export async function analyzeComplaintWithAI(description, locationType) {
  try {
    const { data, error } = await supabase.functions.invoke("analyze-complaint", {
      body: { description, locationType },
    });
    if (error) throw error;
    return {
      category: CATEGORIES.includes(data?.category) ? data.category : "Building",
      score: Number.isFinite(data?.score) ? Math.min(Math.max(data.score, 0), 100) : 10,
    };
  } catch (error) {
    console.error("Complaint analysis failed:", error);
    return fallbackAnalysis(description, locationType);
  }
}

function fallbackAnalysis(description, locationType) {
  const category = detectCategory(description, locationType);
  const score = Math.max(10, calculatePriorityScore({ category, description, locationType }));
  return { category, score };
}

export function detectCategory(description = "", selectedCategory = "") {
  const text = description.toLowerCase();
  const normalizedCategory = selectedCategory.toLowerCase().includes("hostel") ? "Hostel" : selectedCategory;
  let bestCategory = normalizedCategory || "Building";
  let maxMatches = -1;

  const CATEGORY_KEYWORDS = {
    Electrical: ["spark", "short circuit", "fire", "power", "current", "voltage", "burning", "electrical"],
    Network: ["internet", "wifi", "router", "network", "slow", "latency", "disconnect"],
    Classroom: ["fan", "projector", "board", "classroom", "lecture"],
    Security: ["theft", "unsafe", "security", "intruder", "cctv", "gate"],
    Laboratory: ["chemical", "lab", "equipment", "experiment"],
    Hostel: ["hostel", "room", "mess", "warden"],
    Library: ["library", "book", "reading"],
    Washroom: ["washroom", "toilet", "leak", "smell"],
    Building: ["lift", "stair", "corridor", "building"]
  };

  Object.entries(CATEGORY_KEYWORDS).forEach(([category, words]) => {
    const score = words.reduce((acc, word) => (text.includes(word) ? acc + 1 : acc), 0);
    if (score > maxMatches) {
      maxMatches = score;
      bestCategory = category;
    }
  });

  return bestCategory;
}

export function calculatePriorityScore({ category, description, locationType }) {
  const text = (description || "").toLowerCase();
  let score = 0;

  if (category === "Electrical") score += 50;
  if (category === "Security") score += 50;
  if (category === "Network" || category === "Laboratory" || category === "Computer Lab") score += 35;
  if (category === "Classroom") score += 25;
  if (category === "Hostel") score += 15;

  if (text.includes("fire")) score += 40;
  if (text.includes("smoke") || text.includes("urgent") || text.includes("danger")) score += 25;
  if (text.includes("injury") || text.includes("shock")) score += 30;

  if ((locationType || "").toLowerCase().includes("hostel")) score += 10;

  return Math.min(score, 100);
}

export function scoreToPriority(score) {
  if (score >= 80) return "Critical";
  if (score >= 60) return "High";
  if (score >= 40) return "Medium";
  return "Low";
}

export function deriveBuilding(locationType, specificLocation) {
  const locType = (locationType || "").trim();
  const specific = (specificLocation || "").toLowerCase();

  if (locType.toLowerCase().includes("hostel")) return locType;
  if (specific.includes("hostel 1")) return "Hostel 1";
  if (specific.includes("hostel 2")) return "Hostel 2";
  if (specific.includes("hostel 3")) return "Hostel 3";
  if (specific.includes("block a")) return "Block A";
  if (specific.includes("block b")) return "Block B";
  if (specific.includes("library")) return "Main Library";
  if (specific.includes("lab")) return "Lab Complex";
  return locType || "Campus";
}
