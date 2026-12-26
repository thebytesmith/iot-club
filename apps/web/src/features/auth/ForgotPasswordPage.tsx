import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { forgotPasswordSchema } from "@iot-club/shared";
import type { z } from "zod";
import {
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import { scrollToFirstFormError } from "../../lib/form-errors";
import { AuthCard, AuthInput, AuthSubmitButton } from "./auth-ui";

type ForgotValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<ApiErrorState | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotValues) => {
    setServerError(null);
    try {
      await apiRequest("/auth/forgot-password", {
        method: "POST",
        body: values,
      });
      setSubmitted(true);
    } catch (err) {
      setServerError(toApiErrorState(err, "Unable to request password reset."));
    }
  };

  return (
    <AuthCard
      eyebrow="PASSWORD RECOVERY"
      title="Forgot Password"
      subtitle="Enter your email address to receive a time-limited password reset link."
      serverError={serverError}
      footer={
        <Link to="/login" className="portal-auth-link">
          Back to Sign In
        </Link>
      }
    >
      {submitted ? (
        <div
          role="status"
          className="portal-auth-alert portal-auth-alert--success"
        >
          <span>
            If an active account exists for that email address, a password reset
            link has been dispatched.
          </span>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit, scrollToFirstFormError)}
          className="portal-auth-card__form"
          noValidate
        >
          <AuthInput
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            error={errors.email?.message}
            {...register("email")}
          />
          <AuthSubmitButton
            loading={isSubmitting}
            label="Send Reset Link"
            loadingLabel="Sending Link..."
          />
        </form>
      )}
    </AuthCard>
  );
}
