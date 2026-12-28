import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ExternalLink, Mail, X } from "lucide-react";
import type { HomePageConfigDto, HomePersonDto } from "@iot-club/shared";
import { InteractiveGridGlow } from "../../components/InteractiveGridGlow";
import { useAuth } from "../../lib/auth-store";

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function getRoleVariant(person: HomePersonDto): "faculty" | "lead" | "member" {
  if (person.group === "faculty") return "faculty";
  const role = person.role.toLowerCase();
  if (
    role.includes("lead") ||
    role.includes("president") ||
    role.includes("head") ||
    role.includes("core") ||
    role.includes("coordinator")
  ) {
    return "lead";
  }
  return "member";
}

function MemberCard({
  person,
  onOpenConnect,
}: {
  person: HomePersonDto;
  onOpenConnect: (person: HomePersonDto) => void;
}) {
  const showConnect =
    person.canConnect &&
    Boolean(
      (person.email && person.email.trim().length > 0) ||
      (person.linkedinUrl && person.linkedinUrl.trim().length > 0),
    );
  const hasPhoto = Boolean(person.imageUrl && person.imageUrl.trim().length > 0);
  const roleVariant = getRoleVariant(person);

  return (
    <article
      className={`photo-card ${showConnect ? "" : "photo-card--no-connect"}`}
    >
      <div className="photo-card__photo-frame relative w-full overflow-hidden">
        {hasPhoto ? (
          <img
            src={person.imageUrl}
            alt={person.name}
            className="photo-card__img block h-full w-full object-cover object-top"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="photo-card__initials" aria-hidden="true">
            {getInitials(person.name) || "?"}
          </div>
        )}
      </div>

      <div className="photo-card__intro">
        <span className={`photo-card__role photo-card__role--${roleVariant}`}>
          {person.role}
        </span>
        <h3 className="photo-card__name">{person.name}</h3>
      </div>

      {showConnect ? (
        <div className="photo-card__footer">
          <button
            type="button"
            className="photo-card__btn"
            aria-label={`Connect with ${person.name}`}
            onClick={() => {
              onOpenConnect(person);
            }}
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Connect</span>
          </button>
        </div>
      ) : null}
    </article>
  );
}

export function PortalPeople({
  peopleSection,
}: {
  peopleSection: HomePageConfigDto["peopleSection"];
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [selectedPerson, setSelectedPerson] = useState<HomePersonDto | null>(
    null,
  );
  const [copiedEmail, setCopiedEmail] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const { faculty, team } = useMemo(() => {
    const sorted = [...peopleSection.people].sort((a, b) => a.order - b.order);
    return {
      faculty: sorted.filter((p) => p.group === "faculty"),
      team: sorted.filter((p) => p.group === "team"),
    };
  }, [peopleSection.people]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedPerson && !dialog.open) {
      setCopiedEmail(false);
      dialog.showModal();
    } else if (!selectedPerson && dialog.open) {
      dialog.close();
    }
  }, [selectedPerson]);

  const handleClose = () => {
    setSelectedPerson(null);
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      window.setTimeout(() => {
        setCopiedEmail(false);
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <section
      id="people"
      tabIndex={-1}
      className="portal-people"
      aria-labelledby="people-heading"
    >
      <InteractiveGridGlow />
      <div className="portal-people__inner">
        <div className="portal-people__header">
          <h2 id="people-heading" className="portal-people__title">
            {peopleSection.title}
          </h2>
          <p className="portal-people__subtitle">{peopleSection.subtitle}</p>
        </div>

        {peopleSection.people.length === 0 ? (
          <div className="portal-empty-box">
            <p className="portal-empty-box__title">
              Team profiles are coming soon.
            </p>
            <p className="portal-empty-box__desc">
              Faculty advisors and student leads will be listed here soon.
            </p>
            {isAdmin ? (
              <Link
                to="/dashboard/admin/home"
                className="portal-empty-box__btn"
              >
                Manage People on Home Page
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            {faculty.length > 0 ? (
              <div
                className="portal-people__faculty-grid"
                aria-label="Faculty Advisors"
              >
                {faculty.map((person) => (
                  <MemberCard
                    key={person.id}
                    person={person}
                    onOpenConnect={setSelectedPerson}
                  />
                ))}
              </div>
            ) : null}

            {team.length > 0 ? (
              <div
                className="portal-people__team-grid"
                aria-label="Student Leadership Team"
              >
                {team.map((person) => (
                  <MemberCard
                    key={person.id}
                    person={person}
                    onOpenConnect={setSelectedPerson}
                  />
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>

      <dialog
        ref={dialogRef}
        className="portal-dialog"
        aria-labelledby="connect-dialog-title"
        onClose={handleClose}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            handleClose();
          }
        }}
      >
        {selectedPerson ? (
          <div className="portal-dialog__box">
            <div className="portal-dialog__top">
              <span className="portal-dialog__badge">
                {selectedPerson.group === "faculty"
                  ? "FACULTY ADVISOR"
                  : "CLUB TEAM"}
              </span>
              <button
                type="button"
                className="portal-dialog__close"
                onClick={handleClose}
                aria-label="Close connect popup"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="portal-connect__profile">
              <img
                src={selectedPerson.imageUrl}
                alt={selectedPerson.name}
                className="portal-connect__avatar"
              />
              <div>
                <h3 id="connect-dialog-title" className="portal-dialog__title">
                  {selectedPerson.name}
                </h3>
                <p className="portal-connect__role">{selectedPerson.role}</p>
              </div>
            </div>

            <div className="portal-connect__rows">
              {selectedPerson.email ? (
                <div className="portal-connect__row">
                  <div className="portal-connect__row-info">
                    <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="portal-connect__row-label">Email</div>
                      <a
                        href={`mailto:${selectedPerson.email}`}
                        className="portal-connect__row-value"
                      >
                        {selectedPerson.email}
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="portal-connect__copy-btn"
                    onClick={() => {
                      if (selectedPerson.email) {
                        void handleCopyEmail(selectedPerson.email);
                      }
                    }}
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              ) : null}

              {selectedPerson.linkedinUrl ? (
                <div className="portal-connect__row">
                  <div className="portal-connect__row-info">
                    <ExternalLink
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="portal-connect__row-label">LinkedIn</div>
                      <a
                        href={selectedPerson.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="portal-connect__row-value"
                      >
                        {selectedPerson.linkedinUrl}
                      </a>
                    </div>
                  </div>
                  <a
                    href={selectedPerson.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="portal-connect__copy-btn"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
