import { useState } from "react";
import ComplaintCard from "../../components/ComplaintCard";
import { useComplaints } from "../../context/ComplaintContext";
import Button from "../../components/ui/Button";
import { readValidatedImage } from "../../utils/fileValidation";

function HostelComplaints() {
  const { complaints, updateStatus, setResolutionProof } = useComplaints();
  const [proofMap, setProofMap] = useState({});
  const [error, setError] = useState("");

  const assigned = complaints.filter(
    (c) => (c.locationType?.includes("Hostel") || c.building?.includes("Hostel")) && c.assignedTo
  );

  const handleStatus = async (id, status) => {
    setError("");
    try {
      await updateStatus(id, status);
    } catch (err) {
      setError(err.message || "Unable to update complaint status.");
    }
  };

  const uploadProof = async (id, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const dataUrl = await readValidatedImage(file);
      await setResolutionProof(id, dataUrl);
      setProofMap((prev) => ({ ...prev, [id]: dataUrl }));
    } catch (err) {
      e.target.value = "";
      setError(err.message || "Failed to upload resolution proof.");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Hostel Complaints</h2>
        <p className="page-subtitle">Track assigned hostel issues, update statuses, and upload resolution proof.</p>
      </div>
      {error && (
        <p className="rounded-xl border border-rose-300 bg-rose-100/80 p-3 text-sm font-semibold text-rose-600 dark:border-rose-900 dark:bg-rose-900/30">
          {error}
        </p>
      )}
      <div className="grid gap-4">
        {assigned.map((complaint) => {
          const isLocked = complaint.status === "Closed" || complaint.status === "Escalated";
          const preview = proofMap[complaint.id] || complaint.resolutionProof;
          return (
            <ComplaintCard
              key={complaint.id}
              complaint={complaint}
              actions={
                <div className="space-y-3">
                  {!isLocked && (
                    <>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => handleStatus(complaint.id, "In Progress")}>In Progress</Button>
                        <Button onClick={() => handleStatus(complaint.id, "Resolved")}>Resolved</Button>
                      </div>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => uploadProof(complaint.id, e)}
                        className="text-sm"
                      />
                    </>
                  )}
                  {preview && <img src={preview} alt="proof" className="max-h-32 rounded-lg" />}
                </div>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

export default HostelComplaints;
