import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import { Upload } from "lucide-react";
import type { UpdateHomePageConfigInput } from "@iot-club/shared";
import {
	Button,
	Card,
	Input,
	Textarea,
} from "../../../components/ui/Primitives";

export function HeroAboutTab({
	draft,
	setDraft,
	uploadingLogo,
	onNavbarLogoUpload,
}: {
	draft: UpdateHomePageConfigInput;
	setDraft: Dispatch<SetStateAction<UpdateHomePageConfigInput>>;
	uploadingLogo: boolean;
	onNavbarLogoUpload: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
}) {
	return (
		<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<div className="space-y-6">
				<Card className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="text-lg font-semibold text-ink-primary">
							Navbar Logo
						</h2>
						<div className="flex items-center gap-2">
							<label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-subtle">
								<Upload className="h-3.5 w-3.5" aria-hidden="true" />
								<span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
								<input
									type="file"
									accept="image/png,image/webp,image/jpeg"
									className="sr-only"
									disabled={uploadingLogo}
									onChange={(e) => {
										void onNavbarLogoUpload(e);
									}}
								/>
							</label>
							{draft.navbarLogo ? (
								<Button
									size="sm"
									variant="secondary"
									onClick={() => {
										setDraft((p) => ({ ...p, navbarLogo: null }));
									}}
								>
									Reset Default
								</Button>
							) : null}
						</div>
					</div>

					<div className="flex flex-col gap-4 rounded-md border border-line bg-subtle p-3 sm:flex-row sm:items-center">
						<div className="flex h-14 w-32 shrink-0 items-center justify-center rounded border border-line bg-surface p-1.5">
							{draft.navbarLogo?.url ? (
								<img
									src={draft.navbarLogo.url}
									alt={draft.navbarLogo.alt || "IoT Club"}
									className="max-h-full max-w-full object-contain"
								/>
							) : (
								<span className="text-xs font-medium text-ink-muted">
									Default Logo
								</span>
							)}
						</div>
						<p className="text-xs leading-relaxed text-ink-secondary">
							Recommended: transparent PNG or SVG, horizontal aspect ratio ~3:1
							or square 1:1, max 2 MB - automatically scaled with{" "}
							<code>object-contain</code> inside the navbar badge.
						</p>
					</div>

					{draft.navbarLogo ? (
						<Input
							label="Logo Alt Text"
							value={draft.navbarLogo.alt}
							onChange={(e) => {
								setDraft((p) => ({
									...p,
									navbarLogo: p.navbarLogo
										? { ...p.navbarLogo, alt: e.target.value }
										: null,
								}));
							}}
						/>
					) : null}
				</Card>

				<Card className="space-y-4">
					<h2 className="text-lg font-semibold text-ink-primary">
						Hero Section
					</h2>
					<Input
						label="Eyebrow"
						value={draft.hero.eyebrow}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								hero: { ...p.hero, eyebrow: e.target.value },
							}));
						}}
					/>
					<div className="grid grid-cols-2 gap-3">
						<Input
							label="Title Top"
							value={draft.hero.titleTop}
							onChange={(e) => {
								setDraft((p) => ({
									...p,
									hero: { ...p.hero, titleTop: e.target.value },
								}));
							}}
						/>
						<Input
							label="Title Bottom"
							value={draft.hero.titleBottom}
							onChange={(e) => {
								setDraft((p) => ({
									...p,
									hero: { ...p.hero, titleBottom: e.target.value },
								}));
							}}
						/>
					</div>
					<Textarea
						label="Tagline Strip"
						value={draft.hero.tagline}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								hero: { ...p.hero, tagline: e.target.value },
							}));
						}}
					/>
				</Card>
			</div>

			<div className="space-y-6">
				<Card className="space-y-4">
					<h2 className="text-lg font-semibold text-ink-primary">
						About Section
					</h2>
					<Input
						label="Headline"
						value={draft.about.headline}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								about: { ...p.about, headline: e.target.value },
							}));
						}}
					/>
					<Textarea
						label="Description"
						value={draft.about.subtext}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								about: { ...p.about, subtext: e.target.value },
							}));
						}}
					/>
					<Input
						label="Microcontroller Caption"
						value={draft.about.caption}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								about: { ...p.about, caption: e.target.value },
							}));
						}}
					/>
				</Card>

				<Card className="space-y-4">
					<h2 className="text-lg font-semibold text-ink-primary">
						Events Section Heading
					</h2>
					<p className="text-xs text-ink-secondary">
						Actual events are fetched dynamically from the Events module and
						sorted into Upcoming / Past by current date.
					</p>
					<Input
						label="Title"
						value={draft.eventsSection.title}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								eventsSection: {
									...p.eventsSection,
									title: e.target.value,
								},
							}));
						}}
					/>
					<Input
						label="Subtitle"
						value={draft.eventsSection.subtitle}
						onChange={(e) => {
							setDraft((p) => ({
								...p,
								eventsSection: {
									...p.eventsSection,
									subtitle: e.target.value,
								},
							}));
						}}
					/>
				</Card>
			</div>
		</div>
	);
}
