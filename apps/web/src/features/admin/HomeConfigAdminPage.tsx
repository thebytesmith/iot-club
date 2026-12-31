import { useEffect, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Save } from "lucide-react";
import {
  DEFAULT_FOOTER_LINKS,
  DEFAULT_HOME_PAGE_CONFIG,
  updateHomePageConfigSchema,
  type HeroSelectableItemDto,
  type HomePageConfigDto,
  type HomePageResponseDto,
  type HomePersonDto,
  type ProjectDto,
  type UpdateHomePageConfigInput,
} from "@iot-club/shared";
import {
  ApiClientError,
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import {
  Button,
  ErrorBanner,
  LoadingSkeleton,
} from "../../components/ui/Primitives";
import { HeroAboutTab } from "./home-config/HeroAboutTab";
import { ProjectsTab } from "./home-config/ProjectsTab";
import { PeopleTab } from "./home-config/PeopleTab";
import { PersonModal } from "./home-config/PersonModal";
import { JoinFooterTab } from "./home-config/JoinFooterTab";
import { MaintenanceTab } from "./home-config/MaintenanceTab";

type EditorTab = "hero" | "projects" | "people" | "join" | "maintenance";

function toDraftInput(config: HomePageConfigDto): UpdateHomePageConfigInput {
  return {
    navbarLogo: config.navbarLogo ? { ...config.navbarLogo } : null,
    maintenance: { ...config.maintenance },
    heroMode: config.heroMode,
    heroSlides: config.heroSlides.map((s) => ({ ...s })),
    hero: { ...config.hero },
    about: { ...config.about },
    projectsSection: {
      label: config.projectsSection.label,
      featuredProjectIds: [...config.projectsSection.featuredProjectIds],
    },
    eventsSection: { ...config.eventsSection },
    peopleSection: {
      title: config.peopleSection.title,
      subtitle: config.peopleSection.subtitle,
      people: config.peopleSection.people.map((p) => ({ ...p })),
    },
    joinSection: {
      title: config.joinSection.title,
      subtitle: config.joinSection.subtitle,
      headline: config.joinSection.headline,
      description: config.joinSection.description,
      interestCategories: config.joinSection.interestCategories.map((c) => ({
        name: c.name,
        subCategories: [...c.subCategories],
      })),
    },
    socialLinks: config.socialLinks.map((s) => ({ ...s })),
    footer: {
      tagline: config.footer.tagline,
      copyrightText: config.footer.copyrightText,
      links: (config.footer.links.length > 0
        ? config.footer.links
        : DEFAULT_FOOTER_LINKS
      ).map((l) => ({ ...l })),
    },
  };
}

function createEmptyPerson(order: number): HomePersonDto {
  return {
    id: `person-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    group: "team",
    name: "",
    role: "",
    imageUrl: "",
    canConnect: false,
    email: "",
    linkedinUrl: "",
    order,
  };
}

export function HomeConfigAdminPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<EditorTab>("hero");
  const [draft, setDraft] = useState<UpdateHomePageConfigInput>(() => ({
    ...DEFAULT_HOME_PAGE_CONFIG,
  }));
  const [hydrated, setHydrated] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiErrorState | null>(null);

  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPersonIndex, setEditingPersonIndex] = useState<number | null>(
    null,
  );
  const [personForm, setPersonForm] = useState<HomePersonDto>(() =>
    createEmptyPerson(0),
  );
  const [personError, setPersonError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const homeQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () =>
      (await apiRequest<HomePageResponseDto>("/home-config")).data,
  });

  const projectsQuery = useQuery({
    queryKey: ["projects", "home-editor"],
    queryFn: async () =>
      (await apiRequest<ProjectDto[]>("/projects?limit=100")).data,
  });

  const heroOptionsQuery = useQuery({
    queryKey: ["home-hero-options"],
    queryFn: async () =>
      (await apiRequest<HeroSelectableItemDto[]>("/home-config/hero-options"))
        .data,
  });

  useEffect(() => {
    if (homeQuery.data && !hydrated) {
      setDraft(toDraftInput(homeQuery.data.config));
      setHydrated(true);
    }
  }, [homeQuery.data, hydrated]);

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateHomePageConfigInput) =>
      apiRequest<HomePageResponseDto>("/home-config", {
        method: "PUT",
        body: payload,
      }),
    onSuccess: (res) => {
      setActionError(null);
      setSaveMessage("Home page configuration saved.");
      setDraft(toDraftInput(res.data.config));
      void queryClient.invalidateQueries({ queryKey: ["home-config"] });
    },
    onError: (err) => {
      setSaveMessage(null);
      setActionError(
        toApiErrorState(err, "Failed to save home page configuration."),
      );
    },
  });

  const handleSave = () => {
    setSaveMessage(null);
    const parsed = updateHomePageConfigSchema.safeParse(draft);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setActionError({
        message: firstIssue
          ? `${firstIssue.path.join(".") || "Form"}: ${firstIssue.message}`
          : "Please fix validation errors before saving.",
      });
      return;
    }
    setActionError(null);
    saveMutation.mutate(parsed.data);
  };

  const openAddPersonModal = () => {
    setEditingPersonIndex(null);
    setPersonForm(createEmptyPerson(draft.peopleSection.people.length));
    setPersonError(null);
    setPersonModalOpen(true);
  };

  const openEditPersonModal = (index: number) => {
    const existing = draft.peopleSection.people[index];
    if (!existing) return;
    setEditingPersonIndex(index);
    setPersonForm({
      ...existing,
      email: existing.email ?? "",
      linkedinUrl: existing.linkedinUrl ?? "",
    });
    setPersonError(null);
    setPersonModalOpen(true);
  };

  const handlePersonPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setPersonError(null);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await apiRequest<{ url: string; publicId: string }>(
        "/home-config/media",
        {
          method: "POST",
          body: formData,
          isFormData: true,
        },
      );
      setPersonForm((prev) => ({
        ...prev,
        imageUrl: res.data.url,
        imagePublicId: res.data.publicId,
      }));
    } catch (err) {
      setPersonError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to upload image to Cloudinary.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const savePersonToDraft = () => {
    if (personForm.name.trim().length < 2) {
      setPersonError("Name must be at least 2 characters.");
      return;
    }
    if (personForm.role.trim().length < 2) {
      setPersonError("Role must be at least 2 characters.");
      return;
    }
    if (!personForm.imageUrl.trim().startsWith("https://")) {
      setPersonError("Please upload a portrait image.");
      return;
    }
    const emailVal = personForm.email?.trim() ?? "";
    const linkedinVal = personForm.linkedinUrl?.trim() ?? "";
    if (personForm.canConnect && !emailVal && !linkedinVal) {
      setPersonError(
        "Provide an Email or LinkedIn URL when Connect popup is enabled.",
      );
      return;
    }

    const cleanPerson: HomePersonDto = {
      id: personForm.id,
      group: personForm.group,
      name: personForm.name.trim(),
      role: personForm.role.trim(),
      imageUrl: personForm.imageUrl.trim(),
      ...(personForm.imagePublicId
        ? { imagePublicId: personForm.imagePublicId }
        : {}),
      canConnect: personForm.canConnect,
      email: emailVal,
      linkedinUrl: linkedinVal,
      order:
        editingPersonIndex !== null
          ? editingPersonIndex
          : draft.peopleSection.people.length,
    };

    setDraft((prev) => {
      const next = [...prev.peopleSection.people];
      if (editingPersonIndex !== null) {
        next[editingPersonIndex] = cleanPerson;
      } else {
        next.push(cleanPerson);
      }
      return {
        ...prev,
        peopleSection: {
          ...prev.peopleSection,
          people: next.map((p, idx) => ({ ...p, order: idx })),
        },
      };
    });
    setPersonModalOpen(false);
  };

  const handleNavbarLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setActionError({
        message: "Navbar logo must be 2 MB or smaller (PNG, SVG, or WebP).",
      });
      return;
    }
    setUploadingLogo(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await apiRequest<{ url: string; publicId: string }>(
        "/home-config/logo",
        {
          method: "POST",
          body: formData,
          isFormData: true,
        },
      );
      setDraft((prev) => ({
        ...prev,
        navbarLogo: {
          url: res.data.url,
          publicId: res.data.publicId,
          alt: prev.navbarLogo?.alt || "IoT Club",
        },
      }));
    } catch (err) {
      setActionError(toApiErrorState(err, "Failed to upload navbar logo."));
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  if (homeQuery.isLoading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (homeQuery.isError) {
    const loadError = toApiErrorState(
      homeQuery.error,
      "Failed to load home page configuration.",
    );
    return (
      <ErrorBanner
        message={loadError.message}
        requestId={loadError.requestId}
        onRetry={() => {
          void homeQuery.refetch();
        }}
      />
    );
  }

  const allProjects = projectsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Home Page Content Editor
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Configure sections, featured projects, team profiles, and footer
            links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-primary hover:bg-subtle sm:min-h-9"
          >
            <span>View Home Page</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Button onClick={handleSave} loading={saveMutation.isPending}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Save Home Page
          </Button>
        </div>
      </div>

      {actionError ? (
        <ErrorBanner
          message={actionError.message}
          requestId={actionError.requestId}
        />
      ) : null}

      {saveMessage ? (
        <div
          role="status"
          className="rounded-md border border-success-border bg-success-bg px-4 py-3 text-sm font-medium text-success-text"
        >
          {saveMessage}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {(
          [
            { id: "hero", label: "Hero, About & Events" },
            { id: "projects", label: "Featured Projects" },
            { id: "people", label: "People & Connect" },
            { id: "join", label: "Join, Socials & Footer" },
            { id: "maintenance", label: "Site Maintenance" },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            variant={activeTab === tab.id ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              setActiveTab(tab.id);
            }}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {activeTab === "hero" ? (
        <HeroAboutTab
          draft={draft}
          setDraft={setDraft}
          uploadingLogo={uploadingLogo}
          onNavbarLogoUpload={handleNavbarLogoUpload}
          heroOptions={heroOptionsQuery.data ?? []}
          heroOptionsLoading={heroOptionsQuery.isLoading}
        />
      ) : null}

      {activeTab === "projects" ? (
        <ProjectsTab
          draft={draft}
          setDraft={setDraft}
          allProjects={allProjects}
          isLoading={projectsQuery.isLoading}
          onError={setActionError}
        />
      ) : null}

      {activeTab === "people" ? (
        <PeopleTab
          draft={draft}
          setDraft={setDraft}
          onAddPerson={openAddPersonModal}
          onEditPerson={openEditPersonModal}
        />
      ) : null}

      {activeTab === "join" ? (
        <JoinFooterTab draft={draft} setDraft={setDraft} />
      ) : null}

      {activeTab === "maintenance" ? (
        <MaintenanceTab draft={draft} setDraft={setDraft} />
      ) : null}

      <PersonModal
        open={personModalOpen}
        isEditing={editingPersonIndex !== null}
        personForm={personForm}
        setPersonForm={setPersonForm}
        personError={personError}
        uploadingPhoto={uploadingPhoto}
        hasUnsavedChanges={
          editingPersonIndex !== null
            ? JSON.stringify(personForm) !==
              JSON.stringify({
                ...draft.peopleSection.people[editingPersonIndex],
                email:
                  draft.peopleSection.people[editingPersonIndex]?.email ?? "",
                linkedinUrl:
                  draft.peopleSection.people[editingPersonIndex]
                    ?.linkedinUrl ?? "",
              })
            : Boolean(
                personForm.group !== "team" ||
                  personForm.name.trim() ||
                  personForm.role.trim() ||
                  personForm.imageUrl.trim() ||
                  personForm.canConnect ||
                  personForm.email?.trim() ||
                  personForm.linkedinUrl?.trim(),
              )
        }
        onClose={() => {
          setPersonModalOpen(false);
        }}
        onUploadPhoto={handlePersonPhotoUpload}
        onSave={savePersonToDraft}
      />
    </div>
  );
}
