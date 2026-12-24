export const go = (path: string) => { location.hash = path; };
export function Back({ to, label }: { to: string; label: string }) {
  return <a className="back" href={'#' + to} aria-label={label}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13.5 4.5L7 11l6.5 6.5" /></svg></a>;
}
