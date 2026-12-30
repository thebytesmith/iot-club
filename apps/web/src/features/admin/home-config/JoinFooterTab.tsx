import { useState, type Dispatch, type SetStateAction } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  DEFAULT_FOOTER_LINKS,
  HOME_SOCIAL_PLATFORMS,
  type HomeFooterLinkDto,
  type HomeSocialLinkDto,
  type UpdateHomePageConfigInput,
} from "@iot-club/shared";
import {
  Button,
  Card,
  Input,
  Select,
  Textarea,
} from "../../../components/ui/Primitives";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";

export function JoinFooterTab({
  draft,
  setDraft,
}: {
  draft: UpdateHomePageConfigInput;
  setDraft: Dispatch<SetStateAction<UpdateHomePageConfigInput>>;
}) {
  const [confirmRemove, setConfirmRemove] = useState<{
    kind: "footer" | "social";
    index: number;
    label: string;
  } | null>(null);

  const addSocialLink = () => {
    setDraft((prev) => ({
      ...prev,
      socialLinks: [
        ...prev.socialLinks,
        {
          id: `social-${Date.now()}`,
          platform: "github",
          label: "IoT Club GitHub",
          url: "https://github.com/",
        },
      ],
    }));
  };

  const updateSocialLink = (
    index: number,
    patch: Partial<HomeSocialLinkDto>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.map((item, idx) =>
        idx === index ? { ...item, ...patch } : item,
      ),
    }));
  };

  const moveSocialLink = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const list = [...prev.socialLinks];
      const nextIdx = index + direction;
      if (nextIdx < 0 || nextIdx >= list.length) return prev;
      const cur = list[index];
      const target = list[nextIdx];
      if (!cur || !target) return prev;
      list[index] = target;
      list[nextIdx] = cur;
      return { ...prev, socialLinks: list };
    });
  };

  const removeSocialLink = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.filter((_, idx) => idx !== index),
    }));
  };

  const addFooterLink = () => {
    setDraft((prev) => {
      if (prev.footer.links.length >= 10) return prev;
      return {
        ...prev,
        footer: {
          ...prev.footer,
          links: [
            ...prev.footer.links,
            { id: `footer-${Date.now()}`, label: "New Link", url: "/events" },
          ],
        },
      };
    });
  };

  const updateFooterLink = (
    index: number,
    patch: Partial<HomeFooterLinkDto>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        links: prev.footer.links.map((item, idx) =>
          idx === index ? { ...item, ...patch } : item,
        ),
      },
    }));
  };

  const moveFooterLink = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const list = [...prev.footer.links];
      const nextIdx = index + direction;
      if (nextIdx < 0 || nextIdx >= list.length) return prev;
      const cur = list[index];
      const target = list[nextIdx];
      if (!cur || !target) return prev;
      list[index] = target;
      list[nextIdx] = cur;
      return { ...prev, footer: { ...prev.footer, links: list } };
    });
  };

  const removeFooterLink = (index: number) => {
    setDraft((prev) => {
      if (prev.footer.links.length <= 1) return prev;
      return {
        ...prev,
        footer: {
          ...prev.footer,
          links: prev.footer.links.filter((_, idx) => idx !== index),
        },
      };
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-ink-primary">
          Join Section
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Title"
            value={draft.joinSection.title}
            onChange={(e) => {
              setDraft((p) => ({
                ...p,
                joinSection: { ...p.joinSection, title: e.target.value },
              }));
            }}
          />
          <Input
            label="Subtitle"
            value={draft.joinSection.subtitle}
            onChange={(e) => {
              setDraft((p) => ({
                ...p,
                joinSection: { ...p.joinSection, subtitle: e.target.value },
              }));
            }}
          />
        </div>
        <Input
          label="Headline"
          value={draft.joinSection.headline}
          onChange={(e) => {
            setDraft((p) => ({
              ...p,
              joinSection: { ...p.joinSection, headline: e.target.value },
            }));
          }}
        />
        <Textarea
          label="Description"
          value={draft.joinSection.description}
          onChange={(e) => {
            setDraft((p) => ({
              ...p,
              joinSection: {
                ...p.joinSection,
                description: e.target.value,
              },
            }));
          }}
        />

        <div className="space-y-3 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink-primary">Footer</h3>
          <Input
            label="Tagline"
            value={draft.footer.tagline}
            onChange={(e) => {
              setDraft((p) => ({
                ...p,
                footer: { ...p.footer, tagline: e.target.value },
              }));
            }}
          />
          <Input
            label="Copyright Text"
            value={draft.footer.copyrightText}
            onChange={(e) => {
              setDraft((p) => ({
                ...p,
                footer: { ...p.footer, copyrightText: e.target.value },
              }));
            }}
          />

          <div className="space-y-2 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  Footer Links
                </h4>
                <p className="text-xs text-ink-muted">
                  Relative paths (/projects) or https:// URLs.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDraft((p) => ({
                      ...p,
                      footer: {
                        ...p.footer,
                        links: DEFAULT_FOOTER_LINKS.map((l) => ({ ...l })),
                      },
                    }));
                  }}
                >
                  Reset Defaults
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={draft.footer.links.length >= 10}
                  onClick={addFooterLink}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Link
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {draft.footer.links.map((link, idx) => (
                <div
                  key={link.id}
                  className="flex flex-col gap-2 rounded-md border border-line bg-subtle p-2.5 sm:flex-row sm:items-end"
                >
                  <div className="flex-1">
                    <Input
                      label="Label"
                      value={link.label}
                      onChange={(e) => {
                        updateFooterLink(idx, { label: e.target.value });
                      }}
                    />
                  </div>
                  <div className="flex-1">
                    <Input
                      label="Path or URL"
                      value={link.url}
                      onChange={(e) => {
                        updateFooterLink(idx, { url: e.target.value });
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Move ${link.label} up`}
                      disabled={idx === 0}
                      onClick={() => {
                        moveFooterLink(idx, -1);
                      }}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Move ${link.label} down`}
                      disabled={idx === draft.footer.links.length - 1}
                      onClick={() => {
                        moveFooterLink(idx, 1);
                      }}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      aria-label={`Remove ${link.label}`}
                      disabled={draft.footer.links.length <= 1}
                      onClick={() => {
                        setConfirmRemove({
                          kind: "footer",
                          index: idx,
                          label: link.label || "this link",
                        });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-ink-primary">
              Club Channels
            </h2>
            <p className="text-xs text-ink-muted">
              Shown in the public footer.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={addSocialLink}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Channel
          </Button>
        </div>
        {draft.socialLinks.length === 0 ? (
          <p className="text-sm text-ink-secondary">
            No club channels added yet.
          </p>
        ) : (
          <div className="space-y-3">
            {draft.socialLinks.map((link, idx) => (
              <div
                key={link.id}
                className="space-y-3 rounded-md border border-line p-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    label="Platform"
                    value={link.platform}
                    onChange={(e) => {
                      updateSocialLink(idx, {
                        platform: e.target
                          .value as HomeSocialLinkDto["platform"],
                      });
                    }}
                  >
                    {HOME_SOCIAL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Label"
                    value={link.label}
                    onChange={(e) => {
                      updateSocialLink(idx, { label: e.target.value });
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-full min-w-0 sm:min-w-[200px] sm:flex-1">
                    <Input
                      label="HTTPS URL"
                      value={link.url}
                      onChange={(e) => {
                        updateSocialLink(idx, { url: e.target.value });
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Move ${link.label} up`}
                      disabled={idx === 0}
                      onClick={() => {
                        moveSocialLink(idx, -1);
                      }}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Move ${link.label} down`}
                      disabled={idx === draft.socialLinks.length - 1}
                      onClick={() => {
                        moveSocialLink(idx, 1);
                      }}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      aria-label={`Delete ${link.label}`}
                      onClick={() => {
                        setConfirmRemove({
                          kind: "social",
                          index: idx,
                          label: link.label || "this channel",
                        });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmRemove !== null}
        title={
          confirmRemove ? `Remove "${confirmRemove.label}"?` : "Remove item?"
        }
        description="This will remove the item from the Home page footer configuration."
        confirmLabel="Remove"
        onCancel={() => {
          setConfirmRemove(null);
        }}
        onConfirm={() => {
          if (confirmRemove) {
            if (confirmRemove.kind === "footer") {
              removeFooterLink(confirmRemove.index);
            } else {
              removeSocialLink(confirmRemove.index);
            }
            setConfirmRemove(null);
          }
        }}
      />
    </div>
  );
}
