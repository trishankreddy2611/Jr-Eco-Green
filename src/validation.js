"use strict";
const emailPattern = /^[^\s@<>\r\n,;]+@[^\s@<>\r\n,;]+\.[^\s@<>\r\n,;]+$/;
function validateEnquiry(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { errors: { form: "Please supply the enquiry fields in a JSON object." } };
  }
  const value = {};
  const errors = {};
  const limits = {name:120,mobile:30,email:254,message:3000};
  for (const [key, max] of Object.entries(limits)) {
    const raw = input[key];
    if (typeof raw !== "string" || !raw.trim()) {
      errors[key] = "This field is required.";
      continue;
    }
    const text = raw.trim();
    if (text.length > max) {
      errors[key] = "Maximum " + max + " characters.";
      continue;
    }
    // Reject embedded control characters except common message whitespace.
    const invalid = key === "message" ? /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/ : /[\x00-\x1F\x7F]/;
    if (invalid.test(text)) {
      errors[key] = "This field contains an invalid character.";
      continue;
    }
    value[key] = text;
  }
  if (value.mobile) {
    const count = value.mobile.replace(/\D/g, "").length;
    if (!/^\+?[\d ().-]+$/.test(value.mobile) || count < 7 || count > 15) {
      errors.mobile = "Enter a valid mobile number with 7–15 digits.";
    }
  }
  if (value.email && !emailPattern.test(value.email)) errors.email = "Enter a valid email address.";
  return Object.keys(errors).length ? { errors } : { value };
}
function validRequestKey(value) {
  return value === undefined || /^[a-zA-Z0-9_-]{16,128}$/.test(value);
}
module.exports = { validateEnquiry, validRequestKey };
