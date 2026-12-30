import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { HomePageConfigDto } from "@iot-club/shared";
import { useAuth } from "../../lib/auth-store";
import { useDotSpotlight } from "./useDotSpotlight";

export { MembershipApplicationView } from "./MembershipApplicationForm";

export function PortalJoinSection({
  joinSection,
}: {
  joinSection: HomePageConfigDto["joinSection"];
}) {
  const { user } = useAuth();
  const dotRef = useDotSpotlight<HTMLElement>();
  return (
    <section
      ref={dotRef}
      id="join"
      tabIndex={-1}
      className="portal-home-join-cta dot-paper-surface"
      aria-labelledby="home-join-cta-heading"
    >
      <div className="portal-home-join-cta__card">
        <div className="portal-home-join-cta__copy">
          <span className="portal-home-join-cta__eyebrow">Join the Club</span>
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
          <div className="portal-home-join-cta__btn-stack">
            <Link
              to="/join"
              className="portal-home-join-cta__btn portal-home-join-cta__btn--primary"
            >
              <span>Apply to Join</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {!user ? (
              <Link
                to="/login"
                className="portal-home-join-cta__btn portal-home-join-cta__btn--secondary"
              >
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
