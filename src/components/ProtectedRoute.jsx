import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const roleHome = {
  student: "/student/dashboard",
  faculty: "/faculty/dashboard",
  warden: "/warden/dashboard",
  admin: "/admin/dashboard",
};

function ProtectedRoute({ allowedRoles, children }) {
  const { role } = useAuth();
  const location = useLocation();

  if (!role) return <Navigate to="/login" replace state={{ from: location }} />;
  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={roleHome[role] || "/"} replace />;
  }

  return children;
}

export default ProtectedRoute;
