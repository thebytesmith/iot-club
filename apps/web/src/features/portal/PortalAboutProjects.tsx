import { Link } from "react-router-dom";
import { ArrowUpRight, CircuitBoard } from "lucide-react";
import {
  DEFAULT_HOME_PAGE_CONFIG,
  type HomePageConfigDto,
  type ProjectDto,
} from "@iot-club/shared";
import buttonYellow from "../../assets/portal/button_y1.webp";
import eventCardFrame from "../../assets/portal/event_card_frame.webp";
import floatingChip from "../../assets/portal/floating_microcontroller.webp";
import parchmentFrame from "../../assets/portal/parchment_frame.webp";
import tornPageImg from "../../assets/portal/torn_page.webp";
import { getProjectCoverImage } from "../../components/media/media-utils";
import { useAuth } from "../../lib/auth-store";

function formatProjectIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

const EXPLORE_PILLAR_CARDS = [
  {
    number: "01",
    eyebrow: "HARDWARE",
    title: "Sense & connect",
    body: "Explore sensors, circuits, and embedded systems. Build devices that respond to the world.",
  },
  {
    number: "02",
    eyebrow: "SOFTWARE",
    title: "Code & control",
    body: "Write the logic behind the hardware. Connect devices, move data, and bring prototypes to life.",
  },
  {
    number: "03",
    eyebrow: "ARTIFICIAL INTELLIGENCE",
    title: "Learn & adapt",
    body: "Experiment with machine learning and real-world data. Explore what happens when connected things think.",
  },
] as const;

export function PortalAboutProjects({
  about,
  statement,
  projectsSection: _projectsSection,
  featuredProjects,
}: {
  about: HomePageConfigDto["about"];
  statement: string;
  projectsSection: HomePageConfigDto["projectsSection"];
  featuredProjects: ProjectDto[];
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const headline =
    about.headline.trim() || DEFAULT_HOME_PAGE_CONFIG.about.headline;
  const subtext =
    about.subtext.trim() || DEFAULT_HOME_PAGE_CONFIG.about.subtext;
  const caption =
    about.caption.trim() || DEFAULT_HOME_PAGE_CONFIG.about.caption;

  return (
    <section
      id="about"
      tabIndex={-1}
      className="portal-about"
      aria-labelledby="about-heading"
    >
      <div className="portal-about__inner">
        <p className="portal-about__statement">{statement}</p>
        <div className="portal-about__community">
          <div className="portal-about__text">
            <h2 id="about-heading" className="portal-about__headline">
              {headline}
            </h2>
            <p className="portal-about__subtext">{subtext}</p>
          </div>

          <div className="portal-about__visual" aria-hidden="true">
            <div className="portal-about__chip-wrap">
              <img
                src={floatingChip}
                alt=""
                width={328}
                height={209}
                className="portal-about__chip"
                draggable={false}
              />
            </div>
            <p className="portal-about__caption">{caption}</p>
          </div>
        </div>

        <div className="portal-explore">
          <div className="portal-explore__divider">
            <span className="portal-explore__divider-label">
              WHAT WE EXPLORE &amp; BUILD
            </span>
            <span className="portal-explore__divider-line" aria-hidden="true" />
          </div>

          <div className="portal-explore__grid grid grid-cols-1 gap-8 md:grid-cols-3">
            {EXPLORE_PILLAR_CARDS.map((card) => (
              <article
                key={card.number}
                className="explore-card explore-card--pillar"
              >
                <div className="explore-card__frame-wrap" aria-hidden="true">
                  <img
                    src={parchmentFrame}
                    alt=""
                    className="explore-card__frame-img"
                    draggable={false}
                  />
                </div>

                <span className="explore-card__number tabular-nums">
                  {card.number}
                </span>

                <div className="explore-card__body">
                  <p className="explore-card__category">{card.eyebrow}</p>
                  <h3 className="explore-card__title">{card.title}</h3>
                  <p className="explore-card__desc">{card.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>

      <div id="projects" tabIndex={-1} className="portal-projects-band">
        <div className="portal-projects">
          <div className="portal-projects__header">
            <div>
              <h2 className="portal-section-heading portal-section-heading--projects">
                Projects
              </h2>
            </div>
            <div className="portal-section-header__right">
              <Link
                to="/projects"
                className="portal-section-all-link portal-section-all-link--projects"
              >
                <span>All projects</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {featuredProjects.length === 0 ? (
            <div className="portal-empty-box">
              <p className="portal-empty-box__title">
                No featured projects selected yet
              </p>
              <p className="portal-empty-box__desc">
                Active and completed club builds selected by an admin appear
                here. Browse the full project directory in the meantime.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link to="/projects" className="portal-empty-box__btn">
                  Browse Projects Directory
                </Link>
                {isAdmin ? (
                  <Link
                    to="/dashboard/admin/home"
                    className="portal-empty-box__btn"
                  >
                    Select Featured Projects
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="portal-projects__grid">
              {featuredProjects.map((project, index) => {
                const cover = getProjectCoverImage(project);
                const categoryText =
                  project.tags.length > 0
                    ? project.tags.slice(0, 2).join(" · ")
                    : project.status.replace(/_/g, " ");
                return (
                  <article key={project.id} className="event-card">
                    <div className="event-card__photo-slot">
                      {cover?.url ? (
                        <img
                          src={cover.url}
                          alt={cover.alt || project.title}
                          className="event-card__photo"
                          loading="lazy"
                          draggable={false}
                        />
                      ) : (
                        <div className="event-card__photo-placeholder">
                          <CircuitBoard
                            className="h-8 w-8"
                            aria-hidden="true"
                          />
                          <span className="event-card__photo-badge">
                            {categoryText}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="event-card__frame-wrap" aria-hidden="true">
                      <img
                        src={eventCardFrame}
                        alt=""
                        className="event-card__frame-img"
                        draggable={false}
                      />
                    </div>

                    <div className="event-card__date tabular-nums">
                      <span>{formatProjectIndex(index)}</span>
                    </div>

                    <div className="event-card__meta">
                      <h3 className="event-card__title" title={project.title}>
                        {project.title}
                      </h3>
                      <p className="event-card__desc">{project.summary}</p>
                    </div>

                    <Link
                      to={`/projects/${project.id}`}
                      className="event-card__action"
                      aria-label={`View ${project.title} details`}
                    >
                      <img
                        src={buttonYellow}
                        alt=""
                        className="event-card__action-bg"
                        aria-hidden="true"
                        draggable={false}
                      />
                      <span className="event-card__action-label">View</span>
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div
        className="portal-torn-edge portal-torn-edge--into-teal"
        aria-hidden="true"
      >
        <img
          src={tornPageImg}
          alt=""
          className="portal-torn-edge__img"
          draggable={false}
        />
      </div>
    </section>
  );
}
