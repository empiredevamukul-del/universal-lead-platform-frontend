export function formatDateIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
  }).format(new Date(iso));
}

export function formatTimeIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(iso)).replace('AM', 'am').replace('PM', 'pm');
}

export function formatFollowup(iso: string): string {
  return `${formatDateIst(iso)}, ${formatTimeIst(iso)}`;
}
