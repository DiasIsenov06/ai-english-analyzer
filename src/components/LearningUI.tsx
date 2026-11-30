'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import Icon,{type IconName} from './Icon';
import Barys from './Barys';
export function PageHeader({eyebrow,title,description,action}:{eyebrow?:string;title:string;description?:string;action?:ReactNode}){return <header className="page-heading"><div>{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description&&<p className="page-description">{description}</p>}</div>{action}</header>}
export function Meter({value,label,color='lime'}:{value:number;label:string;color?:string}){return <div className={`meter meter-${color}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${Math.min(100,Math.max(0,value))}%`}}/></div>}
export function Loading(){return <div className="loading-panel" role="status"><div className="loader"/><p>Деректер жүктелуде…</p></div>}
export function ErrorNotice({message,retry}:{message:string;retry?:()=>void}){return <div className="notice error" role="alert"><span>{message}</span>{retry&&<button className="text-button" onClick={retry}>Қайталау</button>}</div>}
export function EmptyState({title,description,href='/learn',cta='Сабақтарға өту'}:{title:string;description:string;href?:string;cta?:string}){return <div className="empty-state"><Barys mood="thinking"/><h2>{title}</h2><p>{description}</p><Link href={href} className="button primary">{cta}</Link></div>}
export function Stat({icon,value,label,note,color='purple'}:{icon:IconName;value:string|number;label:string;note?:string;color?:string}){return <div className="stat-card"><div className={`icon-tile ${color}`}><Icon name={icon}/></div><span className="stat-label">{label}</span><strong>{value}</strong>{note&&<small>{note}</small>}</div>}
export const levelNames:Record<string,string>={A1:'Алғашқы қадам',A2:'Күнделікті ағылшын',B1:'Еркін әңгіме',B2:'Сенімді қарым-қатынас',C1:'Күрделі ойлар',C2:'Тілдің нәзік қырлары'};
export const skillNames:Record<string,string>={grammar:'Грамматика',vocabulary:'Сөздік қор',reading:'Оқылым',listening:'Тыңдалым'};
