export function calculateOrderTotal(subtotal, promoCode = "") {
  const base = Number(subtotal) || 0;
  const discount = promoCode.trim().toUpperCase() === "SAVE20" ? base * 0.2 : 0;
  return Number((base - discount).toFixed(2));
}

export function validateCheckoutForm(data) {
  const errors = {};
  if (!data?.customer_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.customer_email)) {
    errors.customer_email = "Valid email required.";
  }
  if (!data?.shipping_zip || !/^\d{5}(-\d{4})?$/.test(String(data.shipping_zip).trim())) {
    errors.shipping_zip = "Valid 5-digit ZIP required.";
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
