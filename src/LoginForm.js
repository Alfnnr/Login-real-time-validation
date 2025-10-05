// LoginForm.jsx
import React, { useState, useEffect, useRef } from "react";
import styles from "./LoginForm.module.css";


const INITIAL_FORM = {
  identifier: "", // email atau username
  password: "",
  rememberMe: false,
};

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60; //kunci jika password salah berkali kali

export default function LoginForm() {
  const [formData, setFormData] = useState(() => {
    const saved = localStorage.getItem("rememberedIdentifier");
    return { ...INITIAL_FORM, identifier: saved || "" };
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [submitMessage, setSubmitMessage] = useState(null); // { type: 'success' | 'error', text }
  const [attempts, setAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState(null); // timestamp ms
  const lockoutTimerRef = useRef(null);

  useEffect(() => {
    // clear timers on unmount
    return () => {
      if (lockoutTimerRef.current) clearInterval(lockoutTimerRef.current);
    };
  }, []);

  // fungsi validasi
  const validateField = (name, value) => {
    switch (name) {
      case "identifier":
        if (!value || !value.toString().trim()) return "Email atau username wajib diisi";
        
        const val = value.toString().trim();
        const isMaybeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
        const isMaybeUsername = /^[a-zA-Z0-9._-]{3,30}$/.test(val); 
        if (!isMaybeEmail && !isMaybeUsername) {
          return "Masukkan email yang valid (example@domain.com) atau username (3-30 karakter)";
        }
        return "";

      case "password":
        if (!value) return "Password wajib diisi";
        if (value.length < 8) return "Password minimal 8 karakter";
        if (!/[A-Z]/.test(value)) return "Password harus mengandung huruf besar (A-Z)";
        if (!/[a-z]/.test(value)) return "Password harus mengandung huruf kecil (a-z)";
        if (!/[0-9]/.test(value)) return "Password harus mengandung angka (0-9)";
        
        return "";

      default:
        return "";
    }
  };

  const validateForm = () => {
    const newErrors = {};
    Object.keys(INITIAL_FORM).forEach((field) => {
      if (field === "rememberMe") return; // no validation
      const err = validateField(field, formData[field]);
      if (err) newErrors[field] = err;
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // password strength
  const getPasswordStrength = (password) => {
    if (!password) return { score: 0, label: "" };
    let score = 0;
    if (password.length >= 8) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    const labels = ["Very Weak", "Weak", "Fair", "Good", "Strong", "Very Strong"];
    return { score, label: labels[score] || "" };
  };

  const passwordStrength = getPasswordStrength(formData.password);

  // real-time perubahan field
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === "checkbox" ? checked : value;
    setFormData((p) => ({ ...p, [name]: val }));

    if (touched[name]) {
      const err = validateField(name, val);
      setErrors((p) => ({ ...p, [name]: err }));
    }
  };

  const handleBlur = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === "checkbox" ? checked : value;
    setTouched((p) => ({ ...p, [name]: true }));
    const err = validateField(name, val);
    setErrors((p) => ({ ...p, [name]: err }));
  };

  // Simulated backend auth call (mock)
  const fakeAuthRequest = (identifier, password) => {
    // For demo: accepted credential pair:
    // email: user@example.com  password: Test1234
    // username: demoUser      password: Test1234
    return new Promise((resolve, reject) => {
      // simulate server processing delay (longer when failing to simulate backoff)
      const baseDelay = 800;
      // add exponential backoff based on attempts
      const delay = baseDelay + Math.min(attempts, 5) * 400;
      setTimeout(() => {
        const normalized = identifier.toLowerCase();
        const ok =
          (normalized === "user@example.com" || normalized === "demouser" || normalized === "demoUser".toLowerCase()) &&
          password === "Test1234";
        if (ok) resolve({ status: "ok", userId: 123, token: "fake-jwt-token" });
        else reject({ status: "error", message: "Credential salah. Periksa kembali email/username dan password." });
      }, delay);
    });
  };

  // Rate-limiting & lockout helpers
  const isLockedOut = () => {
    if (!lockoutUntil) return false;
    return Date.now() < lockoutUntil;
  };

  // submit handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitMessage(null);

    // if locked out, block submit
    if (isLockedOut()) {
      const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
      setSubmitMessage({ type: "error", text: `Terlalu banyak percobaan. Tunggu ${remaining} detik sebelum mencoba lagi.` });
      return;
    }

    // mark touched
    setTouched({ identifier: true, password: true });

    if (!validateForm()) {
      setSubmitMessage({ type: "error", text: "Perbaiki kesalahan pada form sebelum login." });
      return;
    }

    setIsLoading(true);

    try {
      const resp = await fakeAuthRequest(formData.identifier.trim(), formData.password);
      // success
      setSubmitMessage({ type: "success", text: "Login berhasil! Mengarahkan..." });
      setAttempts(0); // reset attempts on success

      // remember identifier if requested
      if (formData.rememberMe) {
        localStorage.setItem("rememberedIdentifier", formData.identifier.trim());
      } else {
        localStorage.removeItem("rememberedIdentifier");
      }

      // simulate storing token
      localStorage.setItem("fakeAuthToken", resp.token);

      // after success display, you would redirect in real app
    } catch (err) {
      // failure -> increment attempts and possibly lock out
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);

      // compute lockout if threshold reached
      if (newAttempts >= MAX_ATTEMPTS) {
        const until = Date.now() + LOCKOUT_SECONDS * 1000;
        setLockoutUntil(until);
        setSubmitMessage({
          type: "error",
          text: `Terlalu banyak percobaan (${newAttempts}). Akun sementara terkunci selama ${LOCKOUT_SECONDS} detik.`,
        });

        // start countdown timer to clear lockout at expiry
        if (lockoutTimerRef.current) clearInterval(lockoutTimerRef.current);
        lockoutTimerRef.current = setInterval(() => {
          if (Date.now() >= until) {
            setLockoutUntil(null);
            setAttempts(0);
            clearInterval(lockoutTimerRef.current);
            lockoutTimerRef.current = null;
          }
        }, 1000);
      } else {
        // exponential backoff suggestion
        const wait = Math.min(10, newAttempts) * 2; // seconds suggested wait
        setSubmitMessage({
          type: "error",
          text: `${err?.message || "Login gagal."} Percobaan ke-${newAttempts}. Tunggu ~${wait}s sebelum mencoba lagi.`,
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  // helper for showing input border class
  const inputStatusClass = (field) => {
    if (errors[field] && touched[field]) return styles.error;
    if (!errors[field] && touched[field]) return styles.valid;
    return "";
  };

  const locked = isLockedOut();
  const lockoutRemaining = locked ? Math.ceil((lockoutUntil - Date.now()) / 1000) : 0;

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Login</h2>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {/* Identifier */}
        <div className={styles.formGroup}>
          <label htmlFor="identifier" className={styles.label}>
            Email atau Username *
          </label>
          <input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            value={formData.identifier}
            onChange={handleChange}
            onBlur={handleBlur}
            className={`${styles.input} ${inputStatusClass("identifier")}`}
            aria-invalid={!!errors.identifier}
            aria-describedby={errors.identifier ? "identifier-error" : undefined}
            placeholder="email@domain.com atau username"
            disabled={locked || isLoading}
          />
          {touched.identifier && errors.identifier && (
            <div id="identifier-error" className={styles.errorText}>
              {errors.identifier}
            </div>
          )}
        </div>

        {/* Password */}
        <div className={styles.formGroup}>
          <label htmlFor="password" className={styles.label}>
            Password *
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={formData.password}
            onChange={handleChange}
            onBlur={handleBlur}
            className={`${styles.input} ${inputStatusClass("password")}`}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
            placeholder="Masukkan password"
            disabled={locked || isLoading}
          />
          {/* password strength bar */}
          {formData.password && (
            <div className={styles.passwordStrength}>
              <div className={styles.strengthBars}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className={styles.strengthBar}
                    data-active={n <= passwordStrength.score}
                    aria-hidden
                    title={passwordStrength.label}
                  />
                ))}
              </div>
              <small className={styles.strengthLabel}>
                {passwordStrength.label} {passwordStrength.score >= 4 && "✓"}
              </small>
            </div>
          )}
          {touched.password && errors.password && (
            <div id="password-error" className={styles.errorText}>
              {errors.password}
            </div>
          )}
        </div>

        {/* Remember + Forgot */}
        <div className={styles.row}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              name="rememberMe"
              checked={formData.rememberMe}
              onChange={handleChange}
              disabled={isLoading || locked}
            />
            Remember me
          </label>

          <div>
            <a href="#forgot" className={styles.forgotLink} onClick={(e) => e.preventDefault()}>
              Forgot password?
            </a>
          </div>
        </div>

        {/* Submit */}
        <div className={styles.formGroup}>
          <button
            type="submit"
            className={styles.submitButton}
            disabled={isLoading || locked}
            aria-busy={isLoading}
          >
            {isLoading ? "Logging in..." : "Login"}
          </button>
        </div>

        {/* Locked out notice */}
        {locked && (
          <div className={styles.lockoutText}>
            Too many attempts. Try again in {lockoutRemaining} second{lockoutRemaining > 1 ? "s" : ""}.
          </div>
        )}

        {/* Submit message */}
        {submitMessage && (
          <div
            className={submitMessage.type === "success" ? styles.successBox : styles.errorBox}
            role="alert"
            aria-live="polite"
          >
            {submitMessage.text}
          </div>
        )}

        {/* Social login (optional) */}
        <div className={styles.socialContainer}>
          <p className={styles.or}>or login with</p>
          <div className={styles.socialButtons}>
            <button type="button" className={styles.socialBtn} onClick={() => alert("Social login: Google (placeholder)")}>
              Continue with Google
            </button>
            <button type="button" className={styles.socialBtn} onClick={() => alert("Social login: Facebook (placeholder)")}>
              Continue with Facebook
            </button>
          </div>
        </div>
      </form>

      <p className={styles.small}>
        Don't have an account? <a href="#register" onClick={(e) => e.preventDefault()}>Create one</a>
      </p>
    </div>
  );
}
