export const VALID_ROLES = ["viewer", "editor", "admin"];

export function validateInvitePayload(payload) {
  const errors = {};
  if (!payload?.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(payload.email))) {
    errors.email = "Enter a valid email address.";
  }
  if (!VALID_ROLES.includes(payload?.role)) {
    errors.role = "Select a valid role.";
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
