import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import logoImg from "../assets/infernoguard-logo.webp";
import {
  useLoginMutation,
  useBootstrapAdminMutation,
  useChangePasswordMutation,
} from "../api/authApi";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { setCredentials, logout } from "../slices/authSlice";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { API_BASE_URL } from "../utils/constants";

type AuthMode = "signin" | "bootstrap" | "change";

interface ApiErrorShape {
  status?: string | number;
  data?:
    | {
        detail?: unknown;
        message?: unknown;
      }
    | string;
}

interface LocationState {
  from?: {
    pathname?: string;
  };
}

function extractReadableMessage(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => extractReadableMessage(item))
      .filter((item): item is string => Boolean(item));
    return parts.length > 0 ? parts.join("; ") : null;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const rawMsg =
      typeof record.msg === "string"
        ? record.msg.trim()
        : typeof record.message === "string"
        ? record.message.trim()
        : typeof record.detail === "string"
        ? record.detail.trim()
        : null;
    if (rawMsg) {
      if (Array.isArray(record.loc) && record.loc.length > 0) {
        const lastLoc = record.loc[record.loc.length - 1];
        if (typeof lastLoc === "string" && lastLoc && lastLoc !== "body") {
          return `${lastLoc}: ${rawMsg}`;
        }
      }
      return rawMsg;
    }
    return (
      extractReadableMessage(record.message) ||
      extractReadableMessage(record.detail) ||
      null
    );
  }
  return null;
}

function formatAuthError(err: unknown, fallback: string): string {
  const apiErr = err as ApiErrorShape | null | undefined;
  if (apiErr?.status === "FETCH_ERROR") {
    return `Cannot reach backend server (${API_BASE_URL}). Check the backend service and API URL.`;
  }
  if (apiErr?.data && typeof apiErr.data === "object") {
    const detailMsg = extractReadableMessage(apiErr.data.detail);
    if (detailMsg) return detailMsg;
    const bodyMsg = extractReadableMessage(apiErr.data.message);
    if (bodyMsg) return bodyMsg;
  }
  if (typeof apiErr?.data === "string" && apiErr.data.trim()) {
    return apiErr.data.trim();
  }
  return fallback;
}

export interface LoginProps {
  /** Optional utility class overrides */
  className?: string;
}

export default function Login({ className = "" }: LoginProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const storedUser = useAppSelector((state) => state.auth.user);

  const [authMode, setAuthMode] = useState<AuthMode>(
    storedUser?.must_change_password ? "change" : "signin"
  );
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [bootstrapEmail, setBootstrapEmail] = useState("");
  const [bootstrapKey, setBootstrapKey] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [login, { isLoading: isLoginLoading }] = useLoginMutation();
  const [bootstrapAdmin, { isLoading: isBootstrapLoading }] = useBootstrapAdminMutation();
  const [changePassword, { isLoading: isPasswordChangeLoading }] = useChangePasswordMutation();
  const isSubmitting = isLoginLoading || isBootstrapLoading || isPasswordChangeLoading;

  const locationState = location.state as LocationState | null;
  const from = locationState?.from?.pathname || "/";

  const effectiveMode: AuthMode =
    storedUser?.must_change_password
      ? "change"
      : authMode === "change" && !storedUser
      ? "signin"
      : authMode;

  React.useEffect(() => {
    if (isAuthenticated && effectiveMode !== "change" && !storedUser?.must_change_password) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, effectiveMode, storedUser, navigate, from]);

  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setErrorMessage("Enter your email/username and temporary or permanent password.");
      return;
    }
    try {
      const payload = trimmed.includes("@")
        ? { email: trimmed, password }
        : { username: trimmed, password };
      const result = await login(payload).unwrap();
      if (!result?.token || !result?.user) {
        setErrorMessage(result?.message || "Sign-in failed. Check your credentials.");
        return;
      }
      dispatch(setCredentials({ token: result.token, user: result.user }));
      if (result.password_change_required || result.user.must_change_password) {
        setAuthMode("change");
        setPassword("");
        setSuccessMessage("Temporary password verified. Set a permanent password to unlock the console.");
        return;
      }
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err, "Authentication failed. Check your credentials."));
    }
  };

  const handleBootstrapSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!bootstrapEmail.trim() || !bootstrapKey.trim()) {
      setErrorMessage("Enter the authorized administrator email and the one-time bootstrap key.");
      return;
    }
    try {
      await bootstrapAdmin({ email: bootstrapEmail.trim(), bootstrapKey: bootstrapKey.trim() }).unwrap();
      setIdentifier(bootstrapEmail.trim());
      setPassword("");
      setBootstrapKey("");
      setAuthMode("signin");
      setSuccessMessage("A temporary administrator password has been emailed. It expires within the configured period.");
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err, "Could not send the administrator sign-in email."));
    }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (newPassword.length < 12) {
      setErrorMessage("Choose a permanent password with at least 12 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("The new passwords do not match.");
      return;
    }
    try {
      const result = await changePassword({ newPassword }).unwrap();
      if (!result?.token || !result?.user) {
        setErrorMessage("The password was changed, but the server did not return a new session. Sign in again.");
        return;
      }
      dispatch(setCredentials({ token: result.token, user: result.user }));
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err, "Could not update the password."));
    }
  };

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  return (
    <div
      className={`min-h-[80vh] flex items-center justify-center py-6 sm:py-10 px-2 min-[320px]:px-4 sm:px-6 lg:px-8 min-w-0 ${className}`}
    >
      <div className="w-full max-w-lg space-y-5 min-w-0">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 bg-[#F7F6F2] border border-[#262A2E] p-1.5 rounded-sm flex items-center justify-center">
            <img src={logoImg} alt="InfernoGuard AI" className="w-full h-full object-contain" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#EDEDEC]">
              InfernoGuard <span className="text-[#D94E1F] font-mono">AI</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#9BA1A6]">
              Industrial Safety &amp; Optical Vision Console
            </p>
          </div>
        </div>

        <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-8">
          {effectiveMode !== "change" && (
            <div className="flex flex-col min-[260px]:flex-row rounded-sm bg-[#0D0F11] p-1 mb-6 border border-[#262A2E] gap-1">
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className={`flex-1 py-2 px-2 text-xs font-medium rounded-sm inline-flex items-center justify-center gap-1.5 transition-colors duration-100 cursor-pointer ${
                  effectiveMode === "signin"
                    ? "bg-[#D94E1F] text-[#EDEDEC]"
                    : "text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23]"
                }`}
              >
                <CustomIcon name="user" size={14} />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode("bootstrap")}
                className={`flex-1 py-2 px-2 text-xs font-medium rounded-sm inline-flex items-center justify-center gap-1.5 transition-colors duration-100 cursor-pointer ${
                  effectiveMode === "bootstrap"
                    ? "bg-[#D94E1F] text-[#EDEDEC]"
                    : "text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23]"
                }`}
              >
                <CustomIcon name="mail" size={14} />
                <span>First-time Admin</span>
              </button>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-sm bg-[#B91C1C]/15 border border-[#B91C1C] p-3 text-xs text-[#FCA5A5] break-words"
            >
              {errorMessage}
            </div>
          )}
          {successMessage && (
            <div
              role="status"
              className="mb-5 rounded-sm bg-[#15803D]/15 border border-[#15803D] p-3 text-xs text-[#86EFAC] break-words"
            >
              {successMessage}
            </div>
          )}

          {effectiveMode === "signin" && (
            <form className="space-y-4" onSubmit={handleLoginSubmit}>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#EDEDEC]">
                  Email or Username
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="operator@infernoguard.local"
                  className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-sm text-[#EDEDEC] placeholder:text-[#6E7681] focus:outline-none focus:border-[#D94E1F]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#EDEDEC]">
                  Password
                </label>
                <div className="flex rounded-sm bg-[#0D0F11] border border-[#262A2E] focus-within:border-[#D94E1F]">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password from your email"
                    className="w-full min-w-0 px-3 py-2 bg-transparent text-sm text-[#EDEDEC] placeholder:text-[#6E7681] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="px-3 text-[#9BA1A6] hover:text-[#EDEDEC] transition-colors duration-100 cursor-pointer shrink-0"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <CustomIcon name={showPassword ? "eye_off" : "eye"} size={15} />
                  </button>
                </div>
              </div>
              <CustomButton
                type="submit"
                variant="primary"
                size="md"
                className="w-full justify-center"
                loading={isSubmitting}
              >
                Sign In to Console
              </CustomButton>
            </form>
          )}

          {effectiveMode === "bootstrap" && (
            <form className="space-y-4" onSubmit={handleBootstrapSubmit}>
              <p className="text-xs leading-relaxed text-[#9BA1A6]">
                Creates the first administrator account. A temporary password is generated on the backend, stored as a bcrypt hash, and delivered by email. The bootstrap key is provided by the deployment owner.
              </p>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#EDEDEC]">
                  Authorized Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={bootstrapEmail}
                  onChange={(e) => setBootstrapEmail(e.target.value)}
                  placeholder="admin@yourdomain.com"
                  className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-sm text-[#EDEDEC] placeholder:text-[#6E7681] focus:outline-none focus:border-[#D94E1F]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#EDEDEC]">
                  One-time Bootstrap Key
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  required
                  value={bootstrapKey}
                  onChange={(e) => setBootstrapKey(e.target.value)}
                  placeholder="Paste the deployment bootstrap key"
                  className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-sm text-[#EDEDEC] placeholder:text-[#6E7681] focus:outline-none focus:border-[#D94E1F]"
                />
              </div>
              <CustomButton
                type="submit"
                variant="primary"
                size="md"
                className="w-full justify-center"
                loading={isSubmitting}
              >
                Generate &amp; Email Temporary Password
              </CustomButton>
            </form>
          )}

          {effectiveMode === "change" && (
            <form className="space-y-4" onSubmit={handleChangePassword}>
              <div>
                <h2 className="text-base font-semibold text-[#EDEDEC]">
                  Set a Permanent Password
                </h2>
                <p className="mt-1 text-xs text-[#9BA1A6]">
                  The temporary password is restricted to this step. Choose a unique password with at least 12 characters.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#EDEDEC]">
                  New Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-sm text-[#EDEDEC] focus:outline-none focus:border-[#D94E1F]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#EDEDEC]">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-sm text-[#EDEDEC] focus:outline-none focus:border-[#D94E1F]"
                />
              </div>
              <CustomButton
                type="submit"
                variant="primary"
                size="md"
                className="w-full justify-center"
                loading={isSubmitting}
              >
                Save Password &amp; Continue
              </CustomButton>
              <button
                type="button"
                onClick={() => {
                  dispatch(logout());
                  setNewPassword("");
                  setConfirmPassword("");
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setAuthMode("signin");
                }}
                className="w-full py-2 text-xs font-medium text-[#9BA1A6] hover:text-[#EDEDEC] transition-colors duration-100 cursor-pointer"
              >
                Sign out / Switch account
              </button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-[#262A2E] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#9BA1A6]">
            <span>[AUTH GATEWAY]</span>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/terms"
                className="hover:text-[#EDEDEC] transition-colors duration-100"
              >
                Terms of Service
              </Link>
              <Link
                to="/privacy"
                className="hover:text-[#EDEDEC] transition-colors duration-100"
              >
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
