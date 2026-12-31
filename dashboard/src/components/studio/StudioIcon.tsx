import type {ReactNode} from 'react';

export type StudioIconName='sales'|'marketing'|'finance'|'operations'|'database';

const paths:Record<StudioIconName,ReactNode>={
  sales:<><path d="M4 19V5"/><path d="M4 19h17"/><path d="m7 14 4-4 3 2 5-6"/><path d="M16 6h3v3"/></>,
  marketing:<><path d="m3 11 18-7-5 17-4-7-9-3Z"/><path d="m12 14 4-4"/><path d="M7 15 5 19"/></>,
  finance:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h.01M17 15h.01"/><circle cx="12" cy="12" r="3"/><path d="M3 9h2M19 15h2"/></>,
  operations:<><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M10 7h3a2 2 0 0 1 2 2v5M12 17h2"/><path d="m12 14 3 3-3 3"/></>,
  database:<><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></>,
};

type Props={name:StudioIconName;size?:number};

export default function StudioIcon({name,size=23}:Props){
  return <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
  >{paths[name]}</svg>;
}
