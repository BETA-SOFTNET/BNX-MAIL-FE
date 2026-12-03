/**
 * Password validation and strength evaluation utilities for BNX Mail.
 */

export const PASSWORD_REQUIREMENTS = [
  {
    id: "minLength",
    label: "Minimum 8 characters",
    test: (pwd) => typeof pwd === "string" && pwd.length >= 8,
  },
  {
    id: "uppercase",
    label: "At least one uppercase letter (A-Z)",
    test: (pwd) => typeof pwd === "string" && /[A-Z]/.test(pwd),
  },
  {
    id: "lowercase",
    label: "At least one lowercase letter (a-z)",
    test: (pwd) => typeof pwd === "string" && /[a-z]/.test(pwd),
  },
  {
    id: "number",
    label: "At least one number (0-9)",
    test: (pwd) => typeof pwd === "string" && /[0-9]/.test(pwd),
  },
  {
    id: "special",
    label: "At least one special character (!@#$%^&*)",
    test: (pwd) => typeof pwd === "string" && /[^A-Za-z0-9\s]/.test(pwd),
  },
];

/**
 * Evaluates password strength and returns individual requirement statuses.
 *
 * @param {string} password
 * @returns {{
 *   checks: Record<string, boolean>,
 *   passedCount: number,
 *   totalCount: number,
 *   isValid: boolean,
 *   strength: "Weak" | "Medium" | "Strong",
 *   scorePercent: number
 * }}
 */
export const evaluatePasswordStrength = (password = "") => {
  const pwd = typeof password === "string" ? password : "";
  const checks = {};
  let passedCount = 0;

  for (const req of PASSWORD_REQUIREMENTS) {
    const passed = req.test(pwd);
    checks[req.id] = passed;
    if (passed) passedCount += 1;
  }

  const totalCount = PASSWORD_REQUIREMENTS.length;
  const isValid = passedCount === totalCount;

  let strength = "Weak";
  let scorePercent = pwd.length > 0 ? 33 : 0;

  if (isValid) {
    strength = "Strong";
    scorePercent = 100;
  } else if (passedCount >= 3) {
    strength = "Medium";
    scorePercent = 66;
  }

  return {
    checks,
    passedCount,
    totalCount,
    isValid,
    strength,
    scorePercent,
  };
};

/**
 * Validates Current Password and New Password fields before submitting Change Password.
 *
 * @param {{ oldPassword: string, newPassword: string }} params
 * @returns {{
 *   isValid: boolean,
 *   errors: { oldPassword?: string, newPassword?: string, form?: string }
 * }}
 */
export const validateChangePassword = ({ oldPassword = "", newPassword = "" } = {}) => {
  const errors = {};

  if (!oldPassword || !oldPassword.trim()) {
    errors.oldPassword = "Current password is required.";
  }

  if (!newPassword || !newPassword.trim()) {
    errors.newPassword = "New password is required.";
  } else if (oldPassword && newPassword === oldPassword) {
    errors.newPassword = "New password must be different from your current password.";
  } else {
    const { isValid } = evaluatePasswordStrength(newPassword);
    if (!isValid) {
      errors.newPassword =
        "New password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};
