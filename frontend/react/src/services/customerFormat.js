const currency = new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", currencyDisplay: "code" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });

export function money(value) {
  return value == null ? "Unavailable" : currency.format(value).replace(/\s/g, " ");
}

export function dateLabel(value) {
  if (!value) return "Unavailable";
  const date = new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : value.length === 10 ? value + "T00:00:00+05:30" : value + "+05:30");
  return Number.isNaN(date.valueOf()) ? "Unavailable" : dateFormat.format(date);
}

