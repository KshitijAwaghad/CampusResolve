import { Link } from "react-router-dom";
import ComplaintCard from "../../components/ComplaintCard";
import { useComplaints } from "../../context/ComplaintContext";
import { useAuth } from "../../context/AuthContext";
import Loader from "../../components/ui/Loader";
import Button from "../../components/ui/Button";

function MyComplaints() {
  const { complaints, loading } = useComplaints();
  const { user, userEmail } = useAuth();
  const myComplaints = complaints.filter((c) =>
    c.createdByUserId
      ? c.createdByUserId === user?.id
      : Boolean(userEmail && c.createdByEmail === userEmail)
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">My Complaints</h2>
        <p className="page-subtitle">Monitor status updates, priority changes, and complaint progress.</p>
      </div>
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader />
        </div>
      ) : myComplaints.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-slate-200/70 bg-white/60 p-6 dark:border-slate-700 dark:bg-slate-900/60">
          <p className="text-sm text-slate-500">You have not submitted any complaints yet.</p>
          <Link to="/student/submit">
            <Button>Submit Your First Complaint</Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {myComplaints.map((complaint) => (
            <div key={complaint.id}>
              <ComplaintCard
                complaint={complaint}
                actions={<Link to={`/student/complaints/${complaint.id}`} className="text-sm font-semibold text-brand-600 hover:text-brand-500">View Details</Link>}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyComplaints;
