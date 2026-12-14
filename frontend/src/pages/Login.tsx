import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useLoginMutation, useRegisterMutation } from "../api/authApi";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { setCredentials } from "../slices/authSlice";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { API_BASE_URL } from "../utils/constants";

function formatAuthError(err: any, fallback: string): string {
  if (err?.status === "FETCH_ERROR") {
    return `Cannot reach backend server (${API_BASE_URL}). Ensure the backend server is running.`;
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

  // Tab mode: "signin" | "signup"
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");

  // Sign In fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Sign Up fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [login, { isLoading: isLoginLoading }] = useLoginMutation();
  const [register, { isLoading: isRegisterLoading }] = useRegisterMutation();

  const isSubmitting = isLoginLoading || isRegisterLoading;

  // If already authenticated, redirect to target or home
  const from = (location.state as any)?.from?.pathname || "/";
  React.useEffect(() => {
    if (isAuthenticated) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, from]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setErrorMessage("Please enter your email/username and password.");
      return;
    }

    try {
      const payload = trimmed.includes("@")
        ? { email: trimmed, password }
        : { username: trimmed, password };

      const result = await login(payload).unwrap();

      if (result && result.token) {
        const userProfile = result.user || {
          id: 1,
          username: trimmed,
          email: trimmed.includes("@") ? trimmed : `${trimmed}@metrosafety.internal`,
          role: "ADMIN",
        };

        dispatch(
          setCredentials({
            token: result.token,
            user: userProfile,
          })
        );
        navigate(from, { replace: true });
      } else {
        setErrorMessage(result?.message || "Invalid credentials. Please try again.");
      }
    } catch (err: any) {
      console.error("Login failed:", err);
      setErrorMessage(
        formatAuthError(err, "Authentication failed. Please check your credentials.")
      );
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!email.trim() || !signupPassword) {
      setErrorMessage("Email and password are required.");
      return;
    }

    if (signupPassword.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
      return;
    }

    if (signupPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-enter.");
      return;
    }

    const calculatedUsername = username.trim() || email.trim().split("@")[0];

    try {
      const payload = {
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        username: calculatedUsername,
        email: email.trim(),
        phone_number: phoneNumber.trim() || undefined,
        password: signupPassword,
        role: "OPERATOR",
      };

      const result = await register(payload).unwrap();

      if (result && result.status === 201) {
        if (result.token && result.user) {
          // Auto-authenticate with the received session token
          dispatch(
            setCredentials({
              token: result.token,
              user: result.user,
            })
          );
          navigate(from, { replace: true });
          return;
        }

        // Fallback: switch to sign in and prompt user to login
        setSuccessMessage("Account created successfully! Logging you in...");
        const loginRes = await login({
          email: email.trim(),
          password: signupPassword,
        }).unwrap();

        if (loginRes?.token) {
          dispatch(
            setCredentials({
              token: loginRes.token,
              user: loginRes.user,
            })
          );
          navigate(from, { replace: true });
        } else {
          setAuthMode("signin");
          setIdentifier(email.trim());
          setPassword(signupPassword);
        }
      } else {
        setErrorMessage(result?.message || "Registration failed. Please check details.");
      }
    } catch (err: any) {
      console.error("Registration failed:", err);
      setErrorMessage(
        formatAuthError(err, "Registration failed. Please check your details and try again.")
      );
    }
  };

  return (
    <div className={`min-h-[85vh] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 ${className}`}>
      <div className="w-full max-w-lg space-y-6">
        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.3)] mb-4 p-2.5">
            <img src="/metro_safety_icon.svg" alt="Metro Safety" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            Metro <span className="text-blue-400">Safety</span>
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-400">
            Station Operations Console & Safety Intelligence
          </p>
        </div>

        {/* Card Container */}
        <div className="rounded-3xl bg-[#0F172A]/85 border border-white/10 p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
          {/* Auth Mode Toggle Tabs */}
          <div className="flex rounded-2xl bg-slate-900/90 p-1 mb-6 border border-white/5">
            <button
              type="button"
              onClick={() => {
                setAuthMode("signin");
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 ${
                authMode === "signin"
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <CustomIcon name="user" size={14} />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("signup");
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 ${
                authMode === "signup"
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <CustomIcon name="user_plus" size={14} />
              <span>First Time / Sign Up</span>
            </button>
          </div>

          {/* Feedback Notices */}
          {errorMessage && (
            <div className="mb-5 rounded-xl bg-red-950/70 border border-red-500/40 p-3.5 flex items-start gap-2.5 text-xs text-red-200">
              <CustomIcon name="alert_triangle" size={16} className="text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 p-3.5 flex items-start gap-2.5 text-xs text-emerald-200">
              <CustomIcon name="check_circle" size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {authMode === "signin" ? (
            <form className="space-y-4" onSubmit={handleLoginSubmit}>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Email or Username
                </label>
                <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <CustomIcon name="user" size={16} />
                  </div>
                  <input
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@metrosafety.internal or username"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Password
                </label>
                <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <CustomIcon name="lock" size={16} />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-white transition-colors cursor-pointer"
                    tabIndex={-1}
                  >
                    <CustomIcon name={showPassword ? "eye_off" : "eye"} size={16} />
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <CustomButton
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full justify-center"
                  loading={isSubmitting}
                >
                  Sign In to Console
                </CustomButton>
              </div>
            </form>
          ) : (
            /* SIGN UP FORM */
            <form className="space-y-4" onSubmit={handleSignUpSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    First Name
                  </label>
                  <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Jane"
                      className="w-full px-3.5 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Last Name
                  </label>
                  <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      className="w-full px-3.5 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Username
                  </label>
                  <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <CustomIcon name="user" size={14} />
                    </div>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="operator1"
                      className="w-full pl-9 pr-3 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Phone Number
                  </label>
                  <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <CustomIcon name="phone" size={14} />
                    </div>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+1-555-0123"
                      className="w-full pl-9 pr-3 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Email Address
                </label>
                <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <CustomIcon name="mail" size={14} />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@metro.internal"
                    className="w-full pl-9 pr-3 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Password
                  </label>
                  <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full px-3.5 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Confirm Password
                  </label>
                  <div className="relative rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500 transition-colors">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full px-3.5 py-2 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                >
                  <CustomIcon name={showPassword ? "eye_off" : "eye"} size={14} />
                  <span>{showPassword ? "Hide" : "Show"} passwords</span>
                </button>
              </div>

              <div className="pt-2">
                <CustomButton
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full justify-center"
                  loading={isSubmitting}
                >
                  Create Account & Login
                </CustomButton>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
