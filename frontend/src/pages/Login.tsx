import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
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

function formatAuthError(err: any, fallback: string): string {
  if (err?.status === "FETCH_ERROR") {
    return `Cannot reach backend server (${API_BASE_URL}). Check the Render service and API URL.`;
  }
  if (err?.data?.detail) return String(err.data.detail);
  if (err?.data?.message) return String(err.data.message);
  if (typeof err?.data === "string" && err.data.trim()) return err.data;
  return fallback;
}

export interface LoginProps {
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
  const from = (location.state as any)?.from?.pathname || "/";

  React.useEffect(() => {
    if (!storedUser && authMode === "change") {
      setAuthMode("signin");
    }
  }, [storedUser, authMode]);

  React.useEffect(() => {
    if (isAuthenticated && authMode !== "change" && !storedUser?.must_change_password) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, authMode, storedUser, navigate, from]);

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
        setSuccessMessage("Temporary password verified. Set a permanent password to unlock the platform.");
        return;
      }
      navigate(from, { replace: true });
    } catch (err: any) {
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
    } catch (err: any) {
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
    } catch (err: any) {
      setErrorMessage(formatAuthError(err, "Could not update the password."));
    }
  };

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  return (
    <div className={`min-h-[85vh] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 ${className}`}>
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center mb-4 p-2.5">
            <img src="/metro_safety_icon.svg" alt="Metro Safety" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            Metro <span className="text-blue-400">Safety</span>
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-400">Station Operations Console & Safety Intelligence</p>
        </div>

        <div className="rounded-3xl bg-[#0F172A]/85 border border-white/10 p-6 sm:p-8">
          {authMode !== "change" && (
            <div className="flex rounded-2xl bg-slate-900/90 p-1 mb-6 border border-white/5">
              <button type="button" onClick={() => switchMode("signin")} className={`flex-1 py-2 text-xs font-semibold rounded-xl ${authMode === "signin" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
                <CustomIcon name="user" size={14} /> <span className="ml-1">Sign In</span>
              </button>
              <button type="button" onClick={() => switchMode("bootstrap")} className={`flex-1 py-2 text-xs font-semibold rounded-xl ${authMode === "bootstrap" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
                <CustomIcon name="mail" size={14} /> <span className="ml-1">First-time Admin</span>
              </button>
            </div>
          )}

          {errorMessage && <div role="alert" className="mb-5 rounded-xl bg-red-950/70 border border-red-500/40 p-3.5 text-xs text-red-200">{errorMessage}</div>}
          {successMessage && <div role="status" className="mb-5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 p-3.5 text-xs text-emerald-200">{successMessage}</div>}

          {authMode === "signin" && (
            <form className="space-y-4" onSubmit={handleLoginSubmit}>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Email or Username</label>
                <input type="text" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="admin@example.com" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Password</label>
                <div className="flex rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500">
                  <input type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password from your email" className="w-full px-3.5 py-2.5 bg-transparent text-sm text-white focus:outline-none" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="px-3 text-slate-400" aria-label={showPassword ? "Hide password" : "Show password"}><CustomIcon name={showPassword ? "eye_off" : "eye"} size={16} /></button>
                </div>
              </div>
              <CustomButton type="submit" variant="primary" size="md" className="w-full justify-center" loading={isSubmitting}>Sign In to Console</CustomButton>
            </form>
          )}

          {authMode === "bootstrap" && (
            <form className="space-y-4" onSubmit={handleBootstrapSubmit}>
              <p className="text-xs text-slate-400">This creates the first administrator account only. The temporary password is generated on the backend, stored as a bcrypt hash in TiDB, and delivered by email. The bootstrap key must be supplied by the deployment owner.</p>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Authorized Administrator Email</label>
                <input type="email" required value={bootstrapEmail} onChange={(e) => setBootstrapEmail(e.target.value)} placeholder="admin@yourdomain.com" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">One-time Bootstrap Key</label>
                <input type="password" autoComplete="off" required value={bootstrapKey} onChange={(e) => setBootstrapKey(e.target.value)} placeholder="Paste the key configured in Render" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <CustomButton type="submit" variant="primary" size="md" className="w-full justify-center" loading={isSubmitting}>Generate & Email Temporary Password</CustomButton>
            </form>
          )}

          {authMode === "change" && (
            <form className="space-y-4" onSubmit={handleChangePassword}>
              <div>
                <h2 className="text-lg font-bold text-white">Set a Permanent Password</h2>
                <p className="mt-1 text-xs text-slate-400">The temporary password is restricted to this step. Choose a unique password with at least 12 characters.</p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">New Password</label>
                <input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Confirm New Password</label>
                <input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <CustomButton type="submit" variant="primary" size="md" className="w-full justify-center" loading={isSubmitting}>Save Password & Continue</CustomButton>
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
                className="w-full py-2 text-xs font-medium text-slate-400 hover:text-white transition-colors"
              >
                Sign out / Switch account
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
