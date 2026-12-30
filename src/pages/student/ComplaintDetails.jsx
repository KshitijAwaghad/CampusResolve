import { useNavigate, useParams } from "react-router-dom";
import { useComplaints } from "../../context/ComplaintContext";
import { useAuth } from "../../context/AuthContext";
import Card from "../../components/ui/Card";
import PriorityBadge from "../../components/PriorityBadge";
import Button from "../../components/ui/Button";
import Loader from "../../components/ui/Loader";

const stages = ["Submitted", "Assigned", "In Progress", "Resolved", "Closed", "Escalated"];

function ComplaintDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { complaints, loading } = useComplaints();
  const { user, userEmail } = useAuth();
  const complaint = complaints.find((c) => c.id === id);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader />
      </div>
    );
  }
  if (!complaint) return <p>Complaint not found.</p>;
  const isOwner = complaint.createdByUserId
    ? complaint.createdByUserId === user?.id
    : Boolean(userEmail && complaint.createdByEmail === userEmail);
  if (!isOwner) return <p>You do not have access to this complaint.</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="page-title">Complaint Details</h2>
        <Button variant="secondary" onClick={() => navigate("/student/complaints")}>
          Back to Complaints
        </Button>
      </div>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-xl font-extrabold">{complaint.title}</h3>
          <PriorityBadge priority={complaint.priority} />
        </div>
        <p className="mt-2 text-slate-600 dark:text-slate-300">{complaint.description}</p>

        <div className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 md:grid-cols-4 dark:bg-slate-800/50">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Category</p>
            <p className="font-medium">{complaint.category}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Location</p>
            <p className="font-medium">{complaint.building} / {complaint.specificLocation}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Status</p>
            <p className="font-medium">{complaint.status}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Assigned To</p>
            <p className="font-medium">{complaint.assignedTo || "Unassigned"}</p>
          </div>
        </div>

        {complaint.image && (
          <div className="mt-5">
            <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Submitted Photo</p>
            <img
              src={complaint.image}
              alt="Complaint attachment"
              className="max-h-64 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
            />
          </div>
        )}

        {complaint.resolutionProof && (
          <div className="mt-5">
            <p className="mb-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">Resolution Proof</p>
            <img
              src={complaint.resolutionProof}
              alt="Resolution proof"
              className="max-h-64 rounded-xl border border-emerald-200 object-cover dark:border-emerald-800"
            />
          </div>
        )}
      </Card>

      <Card>
        <h3 className="mb-4 text-lg font-semibold">Complaint Timeline</h3>
        <div className="space-y-4">
          {stages.map((stage, idx) => {
            const hit = complaint.timeline.some((t) => t.label === stage);
            return (
              <div key={stage} className="flex items-start gap-3">
                <div className={`mt-1 h-3 w-3 rounded-full ${hit ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-600"}`} />
                <div>
                  <p className={hit ? "font-semibold" : "text-slate-500"}>{stage}</p>
                  {idx < stages.length - 1 && <div className="ml-1 mt-1 h-6 w-px bg-slate-300 dark:bg-slate-600" />}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

export default ComplaintDetails;
