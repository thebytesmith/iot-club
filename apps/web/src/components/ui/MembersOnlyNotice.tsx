import { Link } from "react-router-dom";

export function MembersOnlyNotice({
	redirectTo,
	variant = "portal",
}: {
	redirectTo?: string;
	variant?: "portal" | "dashboard";
}) {
	const signInPath = redirectTo
		? `/login?redirect=${encodeURIComponent(redirectTo)}`
		: "/login";

	if (variant === "dashboard") {
		return (
			<div className="space-y-3 rounded-lg border border-line bg-subtle p-4 text-sm text-ink-primary">
				<p className="font-medium">
					Only IoT Club members can register for this event.
				</p>
				<div className="flex flex-wrap gap-2">
					<Link
						to={signInPath}
						className="inline-flex min-h-9 items-center rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-hover"
					>
						Member Sign In
					</Link>
					<Link
						to="/join"
						className="inline-flex min-h-9 items-center rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-hover"
					>
						Apply to Join
					</Link>
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-3 rounded-md border border-line bg-subtle p-4 text-sm text-ink-primary">
			<p className="font-medium">
				Only IoT Club members can register for this event.
			</p>
			<div className="flex flex-wrap gap-2">
				<Link to={signInPath} className="brutal-btn">
					Member Sign In
				</Link>
				<Link to="/join" className="brutal-btn brutal-btn--secondary">
					Apply to Join
				</Link>
			</div>
		</div>
	);
}
