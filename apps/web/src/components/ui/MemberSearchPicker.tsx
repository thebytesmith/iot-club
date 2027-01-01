import { useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import type { UserPublicDto, UserRole } from "@iot-club/shared";
import { Search, UserPlus, X } from "lucide-react";
import { apiRequest } from "../../lib/api-client";
import { statusTone } from "../../lib/status-tone";
import { Button, StatusBadge } from "./Primitives";
import { useToast } from "./toast-context";

export interface MemberPickerOption {
  id: string;
  fullName: string;
  email?: string;
  role?: UserRole;
  department?: string;
  enrollmentNumber?: string;
}

export interface MemberSearchPickerProps {
  mode: "single" | "multi";
  allowedRoles?: UserRole[];
  excludeIds?: string[];
  selected: MemberPickerOption[];
  onChange: (next: MemberPickerOption[]) => void;
  disabled?: boolean;
  label: string;
  placeholder?: string;
  error?: string;
  source?: "directory" | "lookup";
  lookupScope?: "members" | "hackathon_team";
  liveSearch?: boolean;
}

function toPickerOption(user: UserPublicDto): MemberPickerOption {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    ...(user.department ? { department: user.department } : {}),
    ...(user.enrollmentNumber
      ? { enrollmentNumber: user.enrollmentNumber }
      : {}),
  };
}

export function MemberSearchPicker({
  mode,
  allowedRoles,
  excludeIds = [],
  selected,
  onChange,
  disabled = false,
  label,
  placeholder = "Search by name, email, or enrollment no...",
  error,
  source = "directory",
  lookupScope = "members",
  liveSearch = false,
}: MemberSearchPickerProps) {
  const inputId = useId();
  const { showErrorToast } = useToast();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MemberPickerOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [queryHint, setQueryHint] = useState<string | null>(null);

  const excludedSet = useMemo(() => {
    const set = new Set(excludeIds);
    for (const item of selected) {
      set.add(item.id);
    }
    return set;
  }, [excludeIds, selected]);

  const visibleResults = useMemo(
    () =>
      results.filter((item) => {
        if (excludedSet.has(item.id)) return false;
        if (
          allowedRoles &&
          allowedRoles.length > 0 &&
          item.role &&
          !allowedRoles.includes(item.role)
        ) {
          return false;
        }
        return true;
      }),
    [results, excludedSet, allowedRoles],
  );

  const runSearch = useCallback(
    async (rawQuery: string) => {
      if (disabled) return;
      const trimmed = rawQuery.trim();
      if (trimmed.length < 2) {
        if (!liveSearch) {
          setQueryHint("Enter at least 2 characters to search.");
        }
        return;
      }

      setQueryHint(null);
      setLoading(true);
      try {
        if (source === "directory") {
          const params = new URLSearchParams({
            q: trimmed,
            limit: "20",
            status: "active",
          });
          if (allowedRoles && allowedRoles.length === 1 && allowedRoles[0]) {
            params.set("role", allowedRoles[0]);
          } else if (allowedRoles && allowedRoles.length > 1) {
            params.set("roles", allowedRoles.join(","));
          }
          const res = await apiRequest<UserPublicDto[]>(
            `/users?${params.toString()}`,
          );
          setResults(res.data.map(toPickerOption));
        } else {
          const params = new URLSearchParams({
            q: trimmed,
            limit: "20",
            scope: lookupScope,
          });
          if (allowedRoles && allowedRoles.length === 1 && allowedRoles[0]) {
            params.set("role", allowedRoles[0]);
          }
          const res = await apiRequest<MemberPickerOption[]>(
            `/users/lookup?${params.toString()}`,
          );
          setResults(res.data);
        }
        setHasSearched(true);
      } catch (err) {
        showErrorToast(err, "Unable to search members.");
      } finally {
        setLoading(false);
      }
    },
    [allowedRoles, disabled, liveSearch, lookupScope, showErrorToast, source],
  );

  useEffect(() => {
    if (!liveSearch || disabled) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setHasSearched(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [disabled, liveSearch, query, runSearch]);

  const handleSearch = async () => {
    if (loading) return;
    await runSearch(query);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleSearch();
    }
  };

  const handleSelect = (item: MemberPickerOption) => {
    if (disabled) return;
    if (mode === "single") {
      onChange([item]);
      setResults([]);
      setHasSearched(false);
      setQuery("");
      setQueryHint(null);
    } else {
      if (selected.some((s) => s.id === item.id)) return;
      onChange([...selected, item]);
    }
  };

  const handleRemove = (id: string) => {
    if (disabled) return;
    onChange(selected.filter((item) => item.id !== id));
  };

  const singleSelected = mode === "single" ? selected[0] : undefined;

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-ink-primary"
      >
        {label}
      </label>

      {singleSelected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-subtle/50 px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-medium text-ink-primary">
                {singleSelected.fullName}
              </span>
              {singleSelected.role ? (
                <StatusBadge tone={statusTone(singleSelected.role)}>
                  {singleSelected.role}
                </StatusBadge>
              ) : null}
            </div>
            {singleSelected.email || singleSelected.department ? (
              <p className="truncate text-xs text-ink-muted tabular-nums">
                {[
                  singleSelected.email,
                  singleSelected.enrollmentNumber,
                  singleSelected.department,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => {
              handleRemove(singleSelected.id);
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Remove
          </Button>
        </div>
      ) : (
        <>
          {mode === "multi" && selected.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {selected.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-subtle px-3 py-1 text-xs font-medium text-ink-primary"
                >
                  <span className="truncate">{item.fullName}</span>
                  {item.role ? (
                    <StatusBadge tone={statusTone(item.role)}>
                      {item.role}
                    </StatusBadge>
                  ) : null}
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Remove ${item.fullName}`}
                    onClick={() => {
                      handleRemove(item.id);
                    }}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-ink-primary disabled:opacity-50"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id={inputId}
                type="text"
                value={query}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (queryHint) setQueryHint(null);
                }}
                onKeyDown={handleKeyDown}
                aria-invalid={Boolean(error || queryHint)}
                className={`min-h-11 w-full rounded-md border bg-surface pr-3 pl-9 text-base text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${
                  error || queryHint
                    ? "border-danger-border focus:border-danger-border"
                    : "border-line focus:border-accent"
                }`}
              />
            </div>
            {!liveSearch ? (
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                loading={loading}
                onClick={() => {
                  void handleSearch();
                }}
              >
                Search
              </Button>
            ) : null}
          </div>

          {queryHint ? (
            <p className="text-xs text-danger-text">{queryHint}</p>
          ) : null}

          {hasSearched && !loading ? (
            visibleResults.length === 0 ? (
              <p className="rounded-md border border-line bg-subtle/40 px-3 py-2 text-xs text-ink-muted">
                No matching members found.
              </p>
            ) : (
              <ul
                role="list"
                aria-label={`${label} search results`}
                className="max-h-56 divide-y divide-line overflow-y-auto rounded-md border border-line bg-surface"
              >
                {visibleResults.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink-primary">
                          {item.fullName}
                        </span>
                        {item.role ? (
                          <StatusBadge tone={statusTone(item.role)}>
                            {item.role}
                          </StatusBadge>
                        ) : null}
                      </div>
                      {item.email ||
                      item.enrollmentNumber ||
                      item.department ? (
                        <p className="truncate text-xs text-ink-muted tabular-nums">
                          {[
                            item.email,
                            item.enrollmentNumber,
                            item.department,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={disabled}
                      onClick={() => {
                        handleSelect(item);
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      {mode === "single" ? "Select" : "Add"}
                    </Button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </>
      )}

      {error ? (
        <p role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
