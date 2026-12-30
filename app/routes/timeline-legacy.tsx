import { Navigate } from "react-router";

export default function TimelineLegacyRedirect() {
  return <Navigate to="/blog/timeline" replace />;
}
