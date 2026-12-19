import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { Brand } from "../components/Brand";

export function NotFoundPage() {
  return (
    <div className="not-found">
      <Brand />
      <p className="eyebrow">404</p>
      <h1>This page went off-screen.</h1>
      <p className="muted">The link may be broken, or the title was removed from the catalogue.</p>
      <Link to="/" className="btn btn-primary">
        <Compass size={17} /> Back to MaceFlix
      </Link>
    </div>
  );
}
