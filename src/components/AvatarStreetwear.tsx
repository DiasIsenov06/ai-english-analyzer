/** Local vector layers for the independently selectable streetwear pieces. */
const shade = (color: string, amount: number) => {
  const rgb = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return '#' + rgb.map((channel) => Math.round(channel + ((amount > 0 ? 255 : 0) - channel) * Math.abs(amount)).toString(16).padStart(2, '0')).join('');
};

const beanieShape = 'M78 129C76 81 107 50 158 49C211 47 244 79 243 128L239 143Q160 119 81 143Z';

export function StreetwearDefs({ id, color }: { id: string; color: string }) {
  return <>
    <linearGradient id={id + 'puffer'} x1="0" y1="0" x2=".85" y2="1">
      <stop stopColor={shade(color, .34)} /><stop offset=".42" stopColor={color} /><stop offset="1" stopColor={shade(color, -.2)} />
    </linearGradient>
    <linearGradient id={id + 'pufferLining'} x1="0" y1="0" x2="1" y2="1">
      <stop stopColor={shade(color, -.28)} /><stop offset="1" stopColor={shade(color, -.48)} />
    </linearGradient>
    <linearGradient id={id + 'pufferPanel'} x1="0" y1="0" x2="1" y2=".8">
      <stop stopColor={shade(color, .42)} /><stop offset=".55" stopColor={shade(color, .08)} /><stop offset="1" stopColor={shade(color, -.15)} />
    </linearGradient>
    <linearGradient id={id + 'beanieBlue'} x1="0" y1="0" x2=".3" y2="1">
      <stop stopColor="#4C5B9D" /><stop offset="1" stopColor="#1D2755" />
    </linearGradient>
    <linearGradient id={id + 'beanieRed'} x1="0" y1="0" x2=".15" y2="1">
      <stop stopColor="#D94750" /><stop offset="1" stopColor="#AE2437" />
    </linearGradient>
    <linearGradient id={id + 'streetLens'} x1="0" y1="0" x2="1" y2="1">
      <stop stopColor="#3A424F" /><stop offset="1" stopColor="#161D26" />
    </linearGradient>
    <linearGradient id={id + 'roseGold'} x1="0" y1="0" x2=".7" y2="1">
      <stop stopColor="#FFE0BC" /><stop offset=".32" stopColor="#EAB48E" /><stop offset=".65" stopColor="#C5815D" /><stop offset="1" stopColor="#F3C29C" />
    </linearGradient>
    <linearGradient id={id + 'lionMane'} x1="0" y1="0" x2="1" y2=".9">
      <stop stopColor="#F2C29A" /><stop offset=".46" stopColor="#CA835D" /><stop offset="1" stopColor="#99593F" />
    </linearGradient>
    <linearGradient id={id + 'diamond'} x1="0" y1="0" x2="1" y2="1">
      <stop stopColor="#FFFFFF" /><stop offset=".52" stopColor="#BBC8DC" /><stop offset="1" stopColor="#EEF5FF" />
    </linearGradient>
    <clipPath id={id + 'beanieClip'}><path d={beanieShape} /></clipPath>
  </>;
}

export function PufferHood({ id }: { id: string }) {
  return <g>
    <path d="M77 267C37 241 28 210 39 161C49 113 64 73 94 48C112 33 135 27 160 27C185 27 208 33 226 48C256 73 271 113 281 161C292 210 283 241 243 267Z" fill={'url(#' + id + 'puffer)'} stroke="#263044" strokeOpacity=".13" strokeWidth="2" />
    <path d="M84 250C57 225 48 199 58 159C67 119 79 86 103 65C119 52 138 47 160 47C182 47 201 52 217 65C241 86 253 119 262 159C272 199 263 225 236 250L212 271H108Z" fill={'url(#' + id + 'pufferLining)'} />
    <path d="M48 163C57 121 72 78 99 55C113 43 132 36 151 35M168 35C196 37 214 46 231 66" fill="none" stroke="#FFFFFF" strokeOpacity=".3" strokeWidth="8" strokeLinecap="round" />
    <path d="M76 252C51 226 44 204 53 170M244 252C269 226 276 204 267 170" fill="none" stroke="#FFFFFF" strokeOpacity=".18" strokeWidth="7" strokeLinecap="round" />
    <path d="m99 55 7 13m108-13-7 13" stroke="#263044" strokeOpacity=".18" strokeWidth="3" strokeLinecap="round" />
  </g>;
}

export function PufferBody({ id }: { id: string }) {
  return <g>
    <path d="M109 249Q160 282 211 249L236 360H84Z" fill="#222832" />
    <path d="M119 255Q160 285 201 255" fill="none" stroke="#141B23" strokeWidth="8" />
    <path d="M96 239C65 245 44 264 35 295C29 315 29 338 30 360H139L138 315C136 291 123 258 108 246Z" fill={'url(#' + id + 'puffer)'} />
    <path d="M224 239C255 245 276 264 285 295C291 315 291 338 290 360H181L182 315C184 291 197 258 212 246Z" fill={'url(#' + id + 'puffer)'} />
    <path d="M63 267Q82 287 84 324L82 360M257 267Q238 287 236 324L238 360" fill="none" stroke="#283043" strokeOpacity=".16" strokeWidth="2" />
    <path d="M42 283Q82 288 126 276M32 314Q79 320 136 307M30 344Q83 352 139 337M278 283Q238 288 194 276M288 314Q241 320 184 307M290 344Q237 352 181 337" fill="none" stroke="#263044" strokeOpacity=".19" strokeWidth="5" strokeLinecap="round" />
    <path d="M43 277Q50 262 65 257Q91 249 117 264L121 272Q83 281 43 277ZM35 307Q37 294 42 289Q86 295 126 283L132 299Q80 313 35 307ZM33 336Q32 323 35 320Q84 328 135 313L136 329Q85 344 33 336Z" fill="#FFFFFF" opacity=".22" />
    <path d="M277 277Q270 262 255 257Q229 249 203 264L199 272Q237 281 277 277ZM285 307Q283 294 278 289Q234 295 194 283L188 299Q240 313 285 307ZM287 336Q288 323 285 320Q236 328 185 313L184 329Q235 344 287 336Z" fill="#FFFFFF" opacity=".14" />
    <path d="M67 241Q82 225 107 234L131 262L119 286Q105 266 83 261Z" fill={'url(#' + id + 'pufferPanel)'} stroke="#293044" strokeOpacity=".12" strokeWidth="2" />
    <path d="M253 241Q238 225 213 234L189 262L201 286Q215 266 237 261Z" fill={'url(#' + id + 'pufferPanel)'} stroke="#293044" strokeOpacity=".12" strokeWidth="2" />
    <path d="M72 241Q87 232 104 239L115 252Q92 248 82 251ZM248 241Q233 232 216 239L205 252Q228 248 238 251Z" fill="#FFFFFF" opacity=".35" />
    <path d="M119 280Q140 313 140 360M201 280Q180 313 180 360" fill="none" stroke="#2D3441" strokeOpacity=".33" strokeWidth="7" />
    <path d="M119 280Q137 313 137 360M201 280Q183 313 183 360" fill="none" stroke="#F4F5F7" strokeWidth="5.5" strokeDasharray="2.6 3.6" strokeLinecap="round" />
    <path d="M53 352h24m166 0h24" stroke="#FFFFFF" strokeOpacity=".17" strokeWidth="2" strokeLinecap="round" />
    <rect x="178.5" y="342" width="7" height="12" rx="2.5" fill="#DEE3EB" stroke="#7E899D" strokeWidth="1" /><path d="M182 345v4" stroke="#7E899D" strokeWidth="1.5" strokeLinecap="round" />
  </g>;
}

export function UnionBeanie({ id }: { id: string }) {
  return <g>
    <path d={beanieShape} fill="#1D2755" stroke="#111C37" strokeOpacity=".4" strokeWidth="2" />
    <g clipPath={'url(#' + id + 'beanieClip)'}>
      <path d="M69 44h184v103H69Z" fill={'url(#' + id + 'beanieBlue)'} />
      <path d="m74 51 176 84M246 49 76 133" stroke="#F4F0E9" strokeWidth="23" />
      <path d="m77 48 174 83M242 47 75 129" stroke="#C33245" strokeWidth="8" />
      <path d="M69 89h184M157 43v104" stroke="#F6F1EA" strokeWidth="32" />
      <path d="M69 89h184M157 43v104" stroke={'url(#' + id + 'beanieRed)'} strokeWidth="18" />
      <path d="M71 116Q159 88 249 116V151H71Z" fill={'url(#' + id + 'beanieBlue)'} />
      <path d="M141 103Q157 101 175 104V143H141Z" fill="#F0ECE7" /><path d="M149 102Q157 102 167 103V140H149Z" fill={'url(#' + id + 'beanieRed)'} />
      <path d="M80 117Q158 94 241 117" fill="none" stroke="#FFFFFF" strokeOpacity=".14" strokeWidth="4" />
      <path d="M83 135Q160 113 239 135" fill="none" stroke="#121B3A" strokeOpacity=".2" strokeWidth="3" />
      <path d="M91 129v9m10-12v9m10-12v9m10-11v9m10-11v9m57-7v9m10-7v9m10-7v9m10-6v9m10-6v9" stroke="#FFFFFF" strokeOpacity=".08" strokeWidth="2" />
      <path d="M89 88Q102 59 139 57" fill="none" stroke="#FFFFFF" strokeOpacity=".13" strokeWidth="8" strokeLinecap="round" />
    </g>
  </g>;
}

export function StreetShades({ id }: { id: string }) {
  return <g strokeLinejoin="round">
    <path d="m81 149-13-2m171 2 13-2" stroke="#222A35" strokeWidth="8" strokeLinecap="round" />
    <path d="M83 145Q114 140 145 146Q151 147 152 155L147 182Q143 196 119 196Q92 196 87 182L80 153Q79 147 83 145ZM237 145Q206 140 175 146Q169 147 168 155L173 182Q177 196 201 196Q228 196 233 182L240 153Q241 147 237 145Z" fill={'url(#' + id + 'streetLens)'} stroke="#252D37" strokeWidth="7" />
    <path d="M151 156q9-4 18 0" fill="none" stroke="#252D37" strokeWidth="9" />
    <path d="M86 148q27-3 55 1m38 0q28-4 55-1" fill="none" stroke="#697483" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" />
    <path d="m105 177 22-23m58 23 22-23" stroke="#A1ADBF" strokeOpacity=".29" strokeWidth="11" strokeLinecap="round" />
    <circle cx="86" cy="151" r="2" fill="#ADB5C4" opacity=".6" /><circle cx="234" cy="151" r="2" fill="#ADB5C4" opacity=".6" />
  </g>;
}

export function DiamondStuds({ id }: { id: string }) {
  return <g>{[80, 240].map((x) => <g key={x} transform={`translate(${x} 201)`}>
    <rect x="-8.5" y="-8.5" width="17" height="17" rx="5" fill={'url(#' + id + 'roseGold)'} stroke="#A5674C" strokeWidth="1.5" />
    <path d="m-3-6 6 0 3 3v6L3 6h-6l-3-3v-6Z" fill={'url(#' + id + 'diamond)'} />
    <path d="m-3-6 3 6-6-3ZM3-6 0 0l6-3ZM6 3 0 0l3 6ZM-6 3 0 0l-3 6Z" fill="#FFFFFF" opacity=".85" />
    <path d="m-3-6 6 0-3 6Zm9 3v6L0 0Zm-9 9h6L0 0Zm-3-9v6l6-3Z" fill="#8998B0" opacity=".38" />
    <path d="m-5-5 2-1" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
  </g>)}</g>;
}

export function LionChain({ id }: { id: string }) {
  const links = [[110, 261, -40], [117, 272, -30], [128, 281, -19], [142, 286, -7], [158, 288, 0], [174, 286, 7], [188, 281, 19], [199, 272, 30], [206, 261, 40]];
  return <g>
    <path d="M110 257Q115 288 158 290Q201 288 206 257" fill="none" stroke="#734735" strokeOpacity=".3" strokeWidth="13" strokeLinecap="round" />
    {links.map(([x, y, angle]) => <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
      <ellipse rx="10.7" ry="6.9" fill={'url(#' + id + 'roseGold)'} stroke="#A76D4D" strokeWidth="1.6" />
      <path d="M-6-2Q0-6 6-2" fill="none" stroke="#FFE1C4" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M-5 3Q0 5 5 2" fill="none" stroke="#AD6D4C" strokeOpacity=".55" strokeWidth="1.5" strokeLinecap="round" />
    </g>)}
    <path d="M150 286Q158 283 166 286L164 304H152Z" fill={'url(#' + id + 'roseGold)'} stroke="#A86B4B" strokeWidth="1.7" />
    <path d="M154 288h8m-8 3h8" stroke="#FFE2C5" strokeOpacity=".7" strokeWidth="1.8" strokeLinecap="round" />
    <g transform="translate(132 299)">
      <path d="M24 1Q42-2 50 10L45 10Q56 17 54 30L49 26Q53 42 39 54L39 45Q33 54 24 58L23 49L17 53Q12 47 13 40Q4 39 2 31L6 25L1 22L11 15Q11 8 18 5Z" fill={'url(#' + id + 'lionMane)'} stroke="#A16546" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M28 3Q42 3 47 9Q36 7 32 13Q47 14 49 25Q40 18 35 20Q45 30 42 41Q39 30 33 28Q39 42 27 51Q31 36 25 33Q29 45 20 48Q23 39 18 33" fill={'url(#' + id + 'roseGold)'} />
      <path d="M16 8Q25 4 29 9L26 15Q35 18 30 28L24 35Q21 36 18 34L14 38Q10 37 10 33L5 32L4 27L8 24L4 22L13 17Q12 11 16 8Z" fill="#E9AB80" stroke="#AE704D" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M16 10q5-3 8 1l-2 4-5-1Z" fill="#B67A57" /><path d="M15 18h9l-5 4-5-1Z" fill="#8D543A" />
      <path d="m4 22 6 1-2 4-4-1ZM10 31q5 2 8-1" fill="none" stroke="#965F42" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 28h6m1-12 4-1M19 6q8-4 13-1" stroke="#FFDBB7" strokeWidth="2" strokeLinecap="round" />
    </g>
  </g>;
}
