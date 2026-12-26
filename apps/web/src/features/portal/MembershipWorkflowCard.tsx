import { Link } from "react-router-dom";
import type { HomePageConfigDto } from "@iot-club/shared";
import { useAuth } from "../../lib/auth-store";

export function MembershipWorkflowCard({
  joinSection,
}: {
  joinSection: HomePageConfigDto["joinSection"];
}) {
  const { user } = useAuth();
  return (
    <div className="portal-join-workflow-card">
      <p className="membership-info__eyebrow">MEMBERSHIP WORKFLOW</p>
      <h2 className="membership-info__headline">{joinSection.headline}</h2>
      <p className="membership-info__desc">{joinSection.description}</p>

      <ol className="membership-info__steps">
        <li>Submit your application with your email.</li>
        <li>Club admin reviews and approves your application.</li>
        <li>
          Once approved, your email is ready for account setup at{" "}
          <strong>/register</strong>.
        </li>
      </ol>

      {!user ? (
        <div className="membership-info__auth-links">
          <Link to="/register" className="membership-info__auth-btn">
            Already Approved? Create Account
          </Link>
          <Link
            to="/login"
            className="membership-info__auth-btn membership-info__auth-btn--secondary"
          >
            Member Sign In
          </Link>
        </div>
      ) : null}

      <p className="membership-info__event-cta">
        Registering for an event or competition?{" "}
        <Link to="/events" className="membership-info__event-link">
          Click here
        </Link>
      </p>
    </div>
  );
}
