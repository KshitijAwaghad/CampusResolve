import bcrypt from "bcryptjs";
import "./env.js";
import { getDb } from "./db.js";

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "";

function hoursAgo(hours) {
  return Date.now() - hours * 60 * 60 * 1000;
}

function daysAgo(days) {
  return Date.now() - days * 24 * 60 * 60 * 1000;
}

async function seedDemo() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo accounts in production.");
  }
  if (DEMO_PASSWORD.length < 12 || DEMO_PASSWORD.length > 128) {
    throw new Error("Set DEMO_PASSWORD (12 to 128 characters) in your environment before running seed:demo.");
  }

  const db = await getDb();
  const usersCol = db.collection("users");
  const complaintsCol = db.collection("complaints");

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const demoUsers = [
    {
      name: "Dr. Rajesh Nair",
      email: "admin@campusresolve.edu",
      role: "admin",
      department: "",
      hostel: "",
      managedAccount: true,
    },
    {
      name: "Prof. Asha Mehta",
      email: "faculty@campusresolve.edu",
      role: "faculty",
      department: "Computer Science",
      hostel: "",
      managedAccount: true,
    },
    {
      name: "Mr. Vikram Deshmukh",
      email: "warden1@campusresolve.edu",
      role: "warden",
      department: "",
      hostel: "Hostel 1",
      managedAccount: true,
    },
    {
      name: "Ms. Sunita Kulkarni",
      email: "warden2@campusresolve.edu",
      role: "warden",
      department: "",
      hostel: "Hostel 2",
      managedAccount: true,
    },
    {
      name: "Aarav Sharma",
      email: "student@campusresolve.edu",
      role: "student",
      department: "Computer Science",
      hostel: "",
      managedAccount: false,
    },
    {
      name: "Priya Verma",
      email: "priya@campusresolve.edu",
      role: "student",
      department: "Electronics",
      hostel: "",
      managedAccount: false,
    },
    {
      name: "Rohan Patel",
      email: "rohan@campusresolve.edu",
      role: "student",
      department: "Mechanical",
      hostel: "",
      managedAccount: false,
    },
  ];

  const userMap = {};
  for (const u of demoUsers) {
    const res = await usersCol.findOneAndUpdate(
      { email: u.email },
      {
        $set: {
          name: u.name,
          email: u.email,
          role: u.role,
          department: u.department,
          hostel: u.hostel,
          managedAccount: u.managedAccount,
          passwordHash,
        },
        $setOnInsert: {
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    userMap[u.email] = {
      id: res._id.toString(),
      name: res.name,
      email: res.email,
    };
  }

  const aarav = userMap["student@campusresolve.edu"];
  const priya = userMap["priya@campusresolve.edu"];
  const rohan = userMap["rohan@campusresolve.edu"];

  const demoComplaints = [
    {
      demoKey: "demo-01",
      title: "Exposed main breaker wiring sparking near water cooler",
      description: "Live sparks observed from the ground-floor distribution panel next to the drinking water station in Block A. Strong burning smell and immediate shock hazard.",
      category: "Electrical",
      locationType: "Building",
      specificLocation: "Block A Ground Floor Corridor",
      building: "Block A",
      priority: "Critical",
      priorityScore: 95,
      status: "Escalated",
      escalated: true,
      assignedTo: "Prof. Asha Mehta",
      student: aarav,
      timeline: [
        { label: "Submitted", at: hoursAgo(18) },
        { label: "Assigned", at: hoursAgo(16) },
        { label: "Escalated", at: hoursAgo(10) },
      ],
    },
    {
      demoKey: "demo-02",
      title: "Campus Wi-Fi backbone outage in Block B labs",
      description: "Complete packet loss across all three floors of Block B since morning lectures. Online coding assessments cannot connect.",
      category: "Network",
      locationType: "Network",
      specificLocation: "Block B Floors 1-3",
      building: "Block B",
      priority: "High",
      priorityScore: 76,
      status: "In Progress",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: aarav,
      timeline: [
        { label: "Submitted", at: hoursAgo(12) },
        { label: "Assigned", at: hoursAgo(10) },
        { label: "In Progress", at: hoursAgo(6) },
      ],
    },
    {
      demoKey: "demo-03",
      title: "Smart projector overheating and shutting off mid-lecture",
      description: "The ceiling-mounted projector in Classroom 204 turns off after 15 minutes with a thermal warning light.",
      category: "Classroom",
      locationType: "Classroom",
      specificLocation: "Block A Room 204",
      building: "Block A",
      priority: "Medium",
      priorityScore: 48,
      status: "Submitted",
      escalated: false,
      assignedTo: "",
      student: aarav,
      timeline: [{ label: "Submitted", at: hoursAgo(5) }],
    },
    {
      demoKey: "demo-04",
      title: "Reading room AC compressor leaking onto study desks",
      description: "Heavy condensation leak from the central AC duct above the silent reading zone in Main Library.",
      category: "Library",
      locationType: "Library",
      specificLocation: "Main Library 2nd Floor Silent Zone",
      building: "Main Library",
      priority: "Medium",
      priorityScore: 52,
      status: "Resolved",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: aarav,
      timeline: [
        { label: "Submitted", at: daysAgo(4) },
        { label: "Assigned", at: daysAgo(4) + 2 * 3600_000 },
        { label: "In Progress", at: daysAgo(3) },
        { label: "Resolved", at: daysAgo(3) + 6 * 3600_000 },
      ],
    },
    {
      demoKey: "demo-05",
      title: "Fume hood exhaust motor failure in Chemistry Lab",
      description: "Exhaust suction in Lab 3 stopped working during afternoon titration sessions; chemical fumes are lingering indoors.",
      category: "Laboratory",
      locationType: "Laboratory",
      specificLocation: "Lab Complex Room 103",
      building: "Lab Complex",
      priority: "Critical",
      priorityScore: 88,
      status: "In Progress",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: priya,
      timeline: [
        { label: "Submitted", at: hoursAgo(20) },
        { label: "Assigned", at: hoursAgo(18) },
        { label: "In Progress", at: hoursAgo(14) },
      ],
    },
    {
      demoKey: "demo-06",
      title: "North gate CCTV camera offline and streetlamp flickering",
      description: "Two perimeter lights and the north pedestrian gate CCTV feed have been out since last evening.",
      category: "Security",
      locationType: "Security",
      specificLocation: "Block B North Gate Path",
      building: "Block B",
      priority: "High",
      priorityScore: 74,
      status: "Assigned",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: rohan,
      timeline: [
        { label: "Submitted", at: daysAgo(2) },
        { label: "Assigned", at: daysAgo(2) + 4 * 3600_000 },
      ],
    },
    {
      demoKey: "demo-07",
      title: "Hostel 1 third-floor water geyser tripping main MCB",
      description: "Switching on the common bathroom geyser immediately trips the floor circuit breaker and leaves the wing dark.",
      category: "Electrical",
      locationType: "Hostel 1",
      specificLocation: "Hostel 1 Floor 3 Wing B",
      building: "Hostel 1",
      priority: "Critical",
      priorityScore: 84,
      status: "Assigned",
      escalated: false,
      assignedTo: "Mr. Vikram Deshmukh",
      student: aarav,
      timeline: [
        { label: "Submitted", at: hoursAgo(9) },
        { label: "Assigned", at: hoursAgo(7) },
      ],
    },
    {
      demoKey: "demo-08",
      title: "Hostel 1 main entrance biometric turnstile stuck",
      description: "Resident ID cards are not registering on the Hostel 1 entry gate reader after 9 PM.",
      category: "Hostel",
      locationType: "Hostel 1",
      specificLocation: "Hostel 1 Main Lobby",
      building: "Hostel 1",
      priority: "High",
      priorityScore: 66,
      status: "Submitted",
      escalated: false,
      assignedTo: "",
      student: rohan,
      timeline: [{ label: "Submitted", at: hoursAgo(3) }],
    },
    {
      demoKey: "demo-09",
      title: "Hostel 1 mess drinking water purifier filter overdue",
      description: "Water flow from the dining hall RO unit has slowed to a trickle and the service indicator light is red.",
      category: "Hostel",
      locationType: "Hostel 1",
      specificLocation: "Hostel 1 Dining Hall",
      building: "Hostel 1",
      priority: "Medium",
      priorityScore: 50,
      status: "In Progress",
      escalated: false,
      assignedTo: "Mr. Vikram Deshmukh",
      student: rohan,
      timeline: [
        { label: "Submitted", at: daysAgo(1) },
        { label: "Assigned", at: daysAgo(1) + 3 * 3600_000 },
        { label: "In Progress", at: daysAgo(1) + 8 * 3600_000 },
      ],
    },
    {
      demoKey: "demo-10",
      title: "Hostel 2 corridor emergency exit sign broken",
      description: "Emergency exit sign near the east stairwell in Hostel 2 is unlit and hanging loose from its bracket.",
      category: "Hostel",
      locationType: "Hostel 2",
      specificLocation: "Hostel 2 East Stairwell Floor 2",
      building: "Hostel 2",
      priority: "High",
      priorityScore: 68,
      status: "Escalated",
      escalated: true,
      assignedTo: "Ms. Sunita Kulkarni",
      student: priya,
      timeline: [
        { label: "Submitted", at: daysAgo(6) },
        { label: "Assigned", at: daysAgo(6) + 2 * 3600_000 },
        { label: "Escalated", at: daysAgo(5) },
      ],
    },
    {
      demoKey: "demo-11",
      title: "Hostel 2 laundry room drain overflowing",
      description: "Blocked floor drain in the ground-floor laundry bay causes standing water whenever washing machines drain.",
      category: "Washroom",
      locationType: "Hostel 2",
      specificLocation: "Hostel 2 Laundry Bay",
      building: "Hostel 2",
      priority: "Medium",
      priorityScore: 46,
      status: "Resolved",
      escalated: false,
      assignedTo: "Ms. Sunita Kulkarni",
      student: priya,
      timeline: [
        { label: "Submitted", at: daysAgo(12) },
        { label: "Assigned", at: daysAgo(12) + 2 * 3600_000 },
        { label: "In Progress", at: daysAgo(11) },
        { label: "Resolved", at: daysAgo(11) + 5 * 3600_000 },
      ],
    },
    {
      demoKey: "demo-12",
      title: "Broken handrail on Main Library south staircase",
      description: "Two bolts on the first-landing metal handrail came loose; handrail wobbles when holding.",
      category: "Building",
      locationType: "Building",
      specificLocation: "Main Library South Staircase",
      building: "Main Library",
      priority: "High",
      priorityScore: 64,
      status: "Closed",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: aarav,
      timeline: [
        { label: "Submitted", at: daysAgo(35) },
        { label: "Assigned", at: daysAgo(35) + 4 * 3600_000 },
        { label: "In Progress", at: daysAgo(34) },
        { label: "Resolved", at: daysAgo(34) + 8 * 3600_000 },
        { label: "Closed", at: daysAgo(33) },
      ],
    },
    {
      demoKey: "demo-13",
      title: "2nd floor washroom sensor tap running continuously",
      description: "Automated faucet in the Block A 2nd floor washroom fails to shut off, wasting water.",
      category: "Washroom",
      locationType: "Washroom",
      specificLocation: "Block A Floor 2 Washroom",
      building: "Block A",
      priority: "Low",
      priorityScore: 30,
      status: "Closed",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: rohan,
      timeline: [
        { label: "Submitted", at: daysAgo(65) },
        { label: "Assigned", at: daysAgo(65) + 3 * 3600_000 },
        { label: "Resolved", at: daysAgo(64) },
        { label: "Closed", at: daysAgo(64) + 2 * 3600_000 },
      ],
    },
    {
      demoKey: "demo-14",
      title: "Computer Lab ethernet wall ports damaged at row 4",
      description: "Four RJ45 wall jacks at workbench row 4 are physically cracked and loose.",
      category: "Network",
      locationType: "Computer Lab",
      specificLocation: "Lab Complex Computer Lab 2",
      building: "Lab Complex",
      priority: "Medium",
      priorityScore: 44,
      status: "Closed",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: priya,
      timeline: [
        { label: "Submitted", at: daysAgo(95) },
        { label: "Assigned", at: daysAgo(95) + 5 * 3600_000 },
        { label: "Resolved", at: daysAgo(94) },
        { label: "Closed", at: daysAgo(94) + 3 * 3600_000 },
      ],
    },
    {
      demoKey: "demo-15",
      title: "Loose acoustic ceiling tile in Lecture Hall B1",
      description: "Corner ceiling panel near the rear door is sagging slightly after heavy rain.",
      category: "Classroom",
      locationType: "Classroom",
      specificLocation: "Block B Lecture Hall B1",
      building: "Block B",
      priority: "Low",
      priorityScore: 28,
      status: "Resolved",
      escalated: false,
      assignedTo: "Prof. Asha Mehta",
      student: priya,
      timeline: [
        { label: "Submitted", at: daysAgo(125) },
        { label: "Assigned", at: daysAgo(125) + 4 * 3600_000 },
        { label: "Resolved", at: daysAgo(124) },
      ],
    },
  ];

  for (const item of demoComplaints) {
    const submittedAt = item.timeline[0]?.at || Date.now();
    await complaintsCol.updateOne(
      { demoKey: item.demoKey },
      {
        $set: {
          demoKey: item.demoKey,
          title: item.title,
          description: item.description,
          category: item.category,
          locationType: item.locationType,
          specificLocation: item.specificLocation,
          building: item.building,
          priority: item.priority,
          priorityScore: item.priorityScore,
          status: item.status,
          escalated: item.escalated,
          assignedTo: item.assignedTo,
          createdBy: item.student.name,
          createdByEmail: item.student.email,
          createdByUserId: item.student.id,
          timeline: item.timeline,
          image: "",
          resolutionProof: "",
          createdAt: new Date(submittedAt).toISOString(),
        },
      },
      { upsert: true }
    );
  }

  console.log(`Seeded ${demoUsers.length} demo accounts and ${demoComplaints.length} demo complaints.`);
  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("Failed to seed demo data:", err.message);
  process.exit(1);
});
