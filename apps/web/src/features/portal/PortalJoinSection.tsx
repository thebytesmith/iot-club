import { Link } from "react-router-dom";
import type { HomePageConfigDto } from "@iot-club/shared";
import { useAuth } from "../../lib/auth-store";

export { MembershipApplicationView } from "./MembershipApplicationForm";

export function PortalJoinSection({
  joinSection,
}: {
  joinSection: HomePageConfigDto["joinSection"];
}) {
  const { user } = useAuth();
  return (
    <section
      id="join"
      tabIndex={-1}
      className="portal-home-join-cta"
      aria-labelledby="home-join-cta-heading"
    >
      <div className="portal-home-join-cta__card">
        <div className="portal-home-join-cta__copy">
          <h2 id="home-join-cta-heading" className="membership-info__headline">
            {joinSection.title}
          </h2>
          <p className="membership-info__desc mb-0">{joinSection.subtitle}</p>
          <ul className="portal-home-join-cta__highlights">
            <li>Hands-on workshops and hardware sprints</li>
            <li>Team builds and hackathons</li>
            <li>Open to builders and beginners</li>
          </ul>
        </div>

        <div className="portal-home-join-cta__actions">
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/join" className="brutal-btn">
              Apply to Join
            </Link>
            {!user ? (
              <Link to="/login" className="brutal-btn brutal-btn--secondary">
                Member Sign In
              </Link>
            ) : null}
          </div>
          <p className="portal-home-join-cta__note">
            Apply to get started; approved members can sign in anytime.
          </p>
        </div>
      </div>
    </section>
  );
}
