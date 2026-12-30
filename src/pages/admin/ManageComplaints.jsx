import { useState } from "react";
import ComplaintCard from "../../components/ComplaintCard";
import Button from "../../components/ui/Button";
import { useComplaints } from "../../context/ComplaintContext";

function ManageComplaints() {
  const { complaints, escalateComplaint, forceCloseComplaint } = useComplaints();
  const [error, setError] = useState("");

  const runAction = async (fn) => {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err.message || "Unable to update complaint.");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Manage Complaints</h2>
        <p className="page-subtitle">Take direct action on escalations and final closure decisions.</p>
      </div>
      {error && (
        <p className="rounded-xl border border-rose-300 bg-rose-100/80 p-3 text-sm font-semibold text-rose-600 dark:border-rose-900 dark:bg-rose-900/30">
          {error}
        </p>
      )}
      <div className="grid gap-4">
        {complaints.map((complaint) => (
          <ComplaintCard
            key={complaint.id}
            complaint={complaint}
            actions={
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  disabled={complaint.escalated || complaint.status === "Closed"}
                  onClick={() => runAction(() => escalateComplaint(complaint.id))}
                >
                  Escalate
                </Button>
                <Button
                  variant="secondary"
                  disabled={complaint.status === "Closed"}
                  onClick={() => runAction(() => forceCloseComplaint(complaint.id))}
                >
                  Force Close
                </Button>
              </div>
            }
          />
        ))}
        {complaints.length === 0 && (
          <p className="text-sm text-slate-500 italic">No complaints found.</p>
        )}
      </div>
    </div>
  );
}

export default ManageComplaints;
