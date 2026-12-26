import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import { Upload } from "lucide-react";
import type { HomePersonDto, HomePersonGroup } from "@iot-club/shared";
import {
  Button,
  ErrorBanner,
  Input,
  Modal,
  Select,
} from "../../../components/ui/Primitives";

export function PersonModal({
  open,
  isEditing,
  personForm,
  setPersonForm,
  personError,
  uploadingPhoto,
  hasUnsavedChanges,
  onClose,
  onUploadPhoto,
  onSave,
}: {
  open: boolean;
  isEditing: boolean;
  personForm: HomePersonDto;
  setPersonForm: Dispatch<SetStateAction<HomePersonDto>>;
  personError: string | null;
  uploadingPhoto: boolean;
  hasUnsavedChanges: boolean;
  onClose: () => void;
  onUploadPhoto: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onSave: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      confirmOnClose
      hasUnsavedChanges={hasUnsavedChanges}
      title={isEditing ? "Edit Team / Faculty Profile" : "Add Person"}
    >
      <div className="space-y-4">
        {personError ? <ErrorBanner message={personError} /> : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Group"
            value={personForm.group}
            onChange={(e) => {
              setPersonForm((p) => ({
                ...p,
                group: e.target.value as HomePersonGroup,
              }));
            }}
          >
            <option value="faculty">Faculty Advisor</option>
            <option value="team">Student Team</option>
          </Select>
          <Input
            label="Full Name"
            value={personForm.name}
            onChange={(e) => {
              setPersonForm((p) => ({ ...p, name: e.target.value }));
            }}
          />
        </div>

        <Input
          label="Role / Designation"
          placeholder="e.g. Faculty Advisor, Tech Lead"
          value={personForm.role}
          onChange={(e) => {
            setPersonForm((p) => ({ ...p, role: e.target.value }));
          }}
        />

        <div className="space-y-2 rounded-md border border-line bg-subtle p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-primary">
              Portrait Image
            </span>
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary hover:bg-hover">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {uploadingPhoto ? "Uploading..." : "Upload (Cloudinary)"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  void onUploadPhoto(e);
                }}
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            {personForm.imageUrl ? (
              <img
                src={personForm.imageUrl}
                alt="Portrait preview"
                className="h-16 w-16 rounded border border-line object-cover object-top"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded border border-dashed border-line bg-surface text-center text-[11px] text-ink-muted">
                No photo
              </div>
            )}
            <p className="text-xs text-ink-secondary">
              Upload a JPEG, PNG, or WebP portrait (max 5 MB).
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-ink-primary">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={personForm.canConnect}
            onChange={(e) => {
              setPersonForm((p) => ({ ...p, canConnect: e.target.checked }));
            }}
          />
          Show Connect button &amp; popup on Home Page
        </label>

        {personForm.canConnect ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Contact Email"
              type="email"
              placeholder="name@institute.ac.in"
              value={personForm.email ?? ""}
              onChange={(e) => {
                setPersonForm((p) => ({ ...p, email: e.target.value }));
              }}
            />
            <Input
              label="LinkedIn URL"
              placeholder="https://www.linkedin.com/in/..."
              value={personForm.linkedinUrl ?? ""}
              onChange={(e) => {
                setPersonForm((p) => ({ ...p, linkedinUrl: e.target.value }));
              }}
            />
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSave}>Apply to Draft</Button>
        </div>
      </div>
    </Modal>
  );
}
