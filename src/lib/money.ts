const MONEY_FMT = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatMoney(value: number): string {
  return `₹${MONEY_FMT.format(value)}`;
}

export function costPerLead(spend: number, leads: number): string {
  return leads > 0 ? formatMoney(spend / leads) : '-';
}
