import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { resetPasswordSchema } from "@iot-club/shared";
import type { z } from "zod";
import {
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import { scrollToFirstFormError } from "../../lib/form-errors";
import {
  AuthCard,
  AuthInput,
  AuthPasswordInput,
  AuthSubmitButton,
} from "./auth-ui";

type ResetValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<ApiErrorState | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: searchParams.get("token") ?? "",
      newPassword: "",
    },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: values,
      });
      void navigate("/login");
    } catch (err) {
      setServerError(toApiErrorState(err, "Failed to reset password."));
    }
  };

  return (
    <AuthCard
      eyebrow="PASSWORD RESET"
      title="Set New Password"
      subtitle="Provide your reset token and choose a new password."
      serverError={serverError}
      footer={
        <Link to="/login" className="portal-auth-link">
          Back to Sign In
        </Link>
      }
    >
      <form
        onSubmit={handleSubmit(onSubmit, scrollToFirstFormError)}
        className="portal-auth-card__form"
        noValidate
      >
        <AuthInput
          label="Reset token"
          error={errors.token?.message}
          {...register("token")}
        />
        <AuthPasswordInput
          label="New password"
          autoComplete="new-password"
          hint="Minimum 10 characters"
          error={errors.newPassword?.message}
          {...register("newPassword")}
        />
        <AuthSubmitButton
          loading={isSubmitting}
          label="Reset Password"
          loadingLabel="Resetting Password..."
        />
      </form>
    </AuthCard>
  );
}
