export function validateInquiry(input) {
  const errors = {};
  if (!input?.name || !String(input.name).trim()) errors.name = "Name is required.";
  if (!input?.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input.email))) {
    errors.email = "Valid email is required.";
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
