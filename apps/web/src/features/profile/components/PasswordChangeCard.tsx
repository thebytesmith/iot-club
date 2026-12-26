import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordSchema } from "@iot-club/shared";
import type { z } from "zod";
import {
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../../lib/api-client";
import {
  Button,
  Card,
  ErrorBanner,
  Input,
} from "../../../components/ui/Primitives";
import { scrollToFirstFormError } from "../../../lib/form-errors";

type ChangePassValues = z.infer<typeof changePasswordSchema>;

export function PasswordChangeCard({
  onPasswordChanged,
}: {
  onPasswordChanged: () => Promise<void>;
}) {
  const [passNotice, setPassNotice] = useState<string | null>(null);
  const [passError, setPassError] = useState<ApiErrorState | null>(null);

  const passwordForm = useForm<ChangePassValues>({
    resolver: zodResolver(changePasswordSchema),
  });

  const onPasswordSubmit = async (values: ChangePassValues) => {
    setPassNotice(null);
    setPassError(null);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: values,
      });
      setPassNotice(
        "Password updated. Please sign in again on active devices.",
      );
      passwordForm.reset();
      await onPasswordChanged();
    } catch (err) {
      setPassError(toApiErrorState(err, "Failed to change password."));
    }
  };

  return (
    <Card>
      <h2 className="mb-4 text-base font-semibold text-ink-primary">
        Change Password
      </h2>
      {passError ? (
        <div className="mb-4">
          <ErrorBanner
            message={passError.message}
            requestId={passError.requestId}
          />
        </div>
      ) : null}
      {passNotice ? (
        <div className="mb-4 rounded-md border border-success-border bg-success-bg px-3 py-2 text-sm text-success-text">
          {passNotice}
        </div>
      ) : null}
      <form
        onSubmit={passwordForm.handleSubmit(
          onPasswordSubmit,
          scrollToFirstFormError,
        )}
        className="space-y-4"
        noValidate
      >
        <Input
          label="Current password"
          type="password"
          error={passwordForm.formState.errors.currentPassword?.message}
          {...passwordForm.register("currentPassword")}
        />
        <Input
          label="New password"
          type="password"
          hint="Minimum 10 characters"
          error={passwordForm.formState.errors.newPassword?.message}
          {...passwordForm.register("newPassword")}
        />
        <Button
          type="submit"
          loading={passwordForm.formState.isSubmitting}
          className="w-full"
        >
          Update Password
        </Button>
      </form>
    </Card>
  );
}
