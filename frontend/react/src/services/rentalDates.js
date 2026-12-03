export function firstPickupDate() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo" })
    .format(new Date(Date.now() + 86_400_000));
}
