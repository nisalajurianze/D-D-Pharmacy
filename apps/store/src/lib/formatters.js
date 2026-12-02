export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(num);
}

export function formatDate(dateInput, includeTime = false) {
  if (!dateInput) return "";
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return "";

  const options = {
    year: "numeric",
    month: "short",
    day: "numeric"
  };

  if (includeTime) {
    options.hour = "2-digit";
    options.minute = "2-digit";
  }

  return new Intl.DateTimeFormat("en-LK", options).format(date);
}

export function formatPhone(phoneInput) {
  if (!phoneInput) return "";
  const cleaned = String(phoneInput).replace(/\D/g, "");

  if (cleaned.length === 11 && cleaned.startsWith("94")) {
    // 94 77 123 4567 -> +94 77 123 4567
    return `+94 ${cleaned.slice(2, 4)} ${cleaned.slice(4, 7)} ${cleaned.slice(7)}`;
  }

  if (cleaned.length === 10 && cleaned.startsWith("0")) {
    // 077 123 4567 -> 077 123 4567
    return `${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6)}`;
  }

  return phoneInput;
}
