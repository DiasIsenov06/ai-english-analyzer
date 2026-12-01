/** A closed, integrated armor portrait; the learner's saved avatar stays underneath in configuration only. */
export function IronManDefs({ id }: { id: string }) {
  return <>
    <linearGradient id={id + 'ironRed'} x1="0" y1="0" x2=".9" y2="1">
      <stop stopColor="#F65A51" /><stop offset=".42" stopColor="#CA2937" /><stop offset="1" stopColor="#7C1729" />
    </linearGradient>
    <linearGradient id={id + 'ironRedPanel'} x1="0" y1="0" x2=".75" y2="1">
      <stop stopColor="#ED4747" /><stop offset=".55" stopColor="#B92234" /><stop offset="1" stopColor="#86192C" />
    </linearGradient>
    <linearGradient id={id + 'ironGold'} x1="0" y1="0" x2=".65" y2="1">
      <stop stopColor="#FFF1B4" /><stop offset=".28" stopColor="#F6D27F" /><stop offset=".68" stopColor="#DCAC53" /><stop offset="1" stopColor="#A86A30" />
    </linearGradient>
    <linearGradient id={id + 'ironGoldEdge'} x1="0" y1="0" x2="1" y2="1">
      <stop stopColor="#F4CF79" /><stop offset="1" stopColor="#A4652D" />
    </linearGradient>
    <linearGradient id={id + 'ironSteel'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#627482" /><stop offset=".5" stopColor="#243747" /><stop offset="1" stopColor="#112331" />
    </linearGradient>
    <radialGradient id={id + 'ironReactorGlow'}>
      <stop offset=".25" stopColor="#9CF5FF" stopOpacity=".62" /><stop offset=".65" stopColor="#45D8EE" stopOpacity=".28" /><stop offset="1" stopColor="#45D8EE" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={id + 'ironReactor'}>
      <stop stopColor="#FFFFFF" /><stop offset=".65" stopColor="#E3FFFF" /><stop offset="1" stopColor="#61E6F4" />
    </radialGradient>
  </>;
}

export default function AvatarIronMan({ id }: { id: string }) {
  return <g data-avatar-outfit="iron-man" strokeLinejoin="round" strokeLinecap="round">
    <g data-iron-man-part="armor">
      <path d="M111 229L77 241C43 249 24 269 20 306L15 364H305L300 306C296 269 277 249 243 241L209 229Z" fill={'url(#' + id + 'ironRed)'} stroke="#531B2C" strokeWidth="4" />
      <path d="M119 214H201L210 253L188 268H132L110 253Z" fill={'url(#' + id + 'ironSteel)'} stroke="#3D1D2B" strokeWidth="3" />
      <path d="M122 236L136 249H184L198 236M120 245L134 258H186L200 245" fill="none" stroke="#8B9AA1" strokeOpacity=".48" strokeWidth="3" />
      <path d="M31 289L64 285L85 325L75 364H16L21 313Z" fill={'url(#' + id + 'ironGold)'} stroke="#682E2C" strokeWidth="3" />
      <path d="M289 289L256 285L235 325L245 364H304L299 313Z" fill={'url(#' + id + 'ironGoldEdge)'} stroke="#682E2C" strokeWidth="3" />
      <path d="M25 317L64 316L71 339L60 364H16Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#721D30" strokeWidth="3" />
      <path d="M295 317L256 316L249 339L260 364H304Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#721D30" strokeWidth="3" />
      <path d="M35 322H58M262 322H285" stroke="#F77167" strokeOpacity=".65" strokeWidth="3" />
      <path d="M75 242L112 235L106 272L69 289L25 286Q36 252 75 242Z" fill={'url(#' + id + 'ironRed)'} stroke="#651D2D" strokeWidth="3.5" />
      <path d="M245 242L208 235L214 272L251 289L295 286Q284 252 245 242Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#651D2D" strokeWidth="3.5" />
      <path d="M42 268Q60 248 96 247L91 259L66 270Z" fill="#FF9380" opacity=".42" />
      <path d="M224 247Q260 248 278 268L254 265L229 257Z" fill="#FF9380" opacity=".26" />
      <path d="M39 280L67 281L96 268M281 280L253 281L224 268" fill="none" stroke="#8B1E30" strokeWidth="3" />
      <path d="M108 247L132 260H188L212 247L253 269L235 318L208 335L202 364H118L112 335L85 318L67 269Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#641C2D" strokeWidth="3.5" />
      <path d="M110 249L134 263H186L210 249L215 256L189 272H131L105 256Z" fill={'url(#' + id + 'ironGoldEdge)'} />
      <path d="M102 261L129 276L134 286L101 281L81 272Z" fill="#F45E54" />
      <path d="M218 261L191 276L186 286L219 281L239 272Z" fill="#E74643" />
      <path d="M97 289L126 299L128 315L109 327L90 314Z" fill="#8C1D30" />
      <path d="M223 289L194 299L192 315L211 327L230 314Z" fill="#7C1B2C" />
      <path d="M87 302L96 307L109 329L105 338L88 324Z" fill={'url(#' + id + 'ironGold)'} />
      <path d="M233 302L224 307L211 329L215 338L232 324Z" fill={'url(#' + id + 'ironGoldEdge)'} />
      <path d="M130 323L144 332H176L190 323L201 338L196 363H124L119 338Z" fill={'url(#' + id + 'ironRed)'} stroke="#681C2C" strokeWidth="3" />
      <path d="M126 341H194M126 355H194" stroke="#7E1B2C" strokeWidth="4" />
      <path d="M135 336H185M134 350H186" stroke="#F05E52" strokeOpacity=".55" strokeWidth="2.5" />
      <path d="M102 270L122 280M198 280L218 270" stroke="#FFB294" strokeOpacity=".55" strokeWidth="2.5" />
    </g>
    <g data-iron-man-part="reactor">
      <circle cx="160" cy="296" r="37" fill={'url(#' + id + 'ironReactorGlow)'} />
      <circle cx="160" cy="296" r="27" fill={'url(#' + id + 'ironSteel)'} stroke="#521F2B" strokeWidth="3" />
      <circle cx="160" cy="296" r="22.5" fill="#45CDE4" stroke="#B4F9FF" strokeWidth="2" />
      <circle cx="160" cy="296" r="17" fill={'url(#' + id + 'ironReactor)'} stroke="#36798E" strokeWidth="2" />
      <path d="M160 274v5m0 34v5m-22-22h5m34 0h5m-37.5-15.5 3.5 3.5m24 24 3.5 3.5m-31 0 3.5-3.5m24-24 3.5-3.5" stroke="#2F8196" strokeWidth="2.8" />
      <circle cx="160" cy="296" r="11.5" fill="#F4FFFF" />
      <path d="M146 282Q159 272 174 282" fill="none" stroke="white" strokeOpacity=".65" strokeWidth="2" />
    </g>
    <g data-iron-man-part="helmet">
      <path d="M73 113L62 121L61 169L76 184L88 174V122Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#521B2C" strokeWidth="3" />
      <path d="M247 113L258 121L259 169L244 184L232 174V122Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#521B2C" strokeWidth="3" />
      <path d="M160 36C107 36 79 55 73 97L69 158Q70 187 88 207L120 235Q160 249 200 235L232 207Q250 187 251 158L247 97C241 55 213 36 160 36Z" fill={'url(#' + id + 'ironRed)'} stroke="#521A2B" strokeWidth="4" />
      <path d="M84 101Q89 61 130 51M179 45Q219 49 236 80" fill="none" stroke="#FF9A80" strokeOpacity=".55" strokeWidth="5" />
      <path d="M80 166L94 189L113 204L118 225L91 203L78 179Z" fill="#EF4B46" />
      <path d="M240 166L226 189L207 204L202 225L229 203L242 179Z" fill="#861A2C" />
      <path d="M111 64L136 59L143 81H177L184 59L209 64L226 94L229 131L218 156L222 181L196 212L178 224H142L124 212L98 181L102 156L91 131L94 94Z" fill={'url(#' + id + 'ironGold)'} stroke="#89532D" strokeWidth="2.5" />
      <path d="M112 66L134 62L139 80L112 88L98 114L99 96Z" fill="#FFF2BF" opacity=".8" />
      <path d="M184 62L208 67L222 96L224 118L211 90L179 82Z" fill="#E8BF6A" />
      <path d="M146 40H174L177 76L169 88H151L143 76Z" fill={'url(#' + id + 'ironRedPanel)'} stroke="#8F2730" strokeWidth="2" />
      <path d="M152 46H168L170 69H150Z" fill="#F16A58" opacity=".5" />
      <path d="M98 119L145 128L153 144L148 162L126 149L104 145Z" fill="#CCA151" />
      <path d="M222 119L175 128L167 144L172 162L194 149L216 145Z" fill="#B88640" />
      <path d="M96 127L144 135L145 150L104 145Z" fill="#24313C" stroke="#86552E" strokeWidth="2" />
      <path d="M224 127L176 135L175 150L216 145Z" fill="#24313C" stroke="#86552E" strokeWidth="2" />
      <path d="M105 134L139 140L139 145L108 141ZM215 134L181 140L181 145L212 141Z" fill="#75F0FF" stroke="#6DE7F5" strokeOpacity=".3" strokeWidth="7" />
      <path d="M105 134L139 140L139 145L108 141ZM215 134L181 140L181 145L212 141Z" fill="#E3FFFF" />
      <path d="M108 154L123 162L132 183L120 195L102 179Z" fill="#B9833C" opacity=".7" />
      <path d="M212 154L197 162L188 183L200 195L218 179Z" fill="#A87134" opacity=".8" />
      <path d="M146 150L154 133H166L174 150L177 173L166 179H154L143 173Z" fill="#EAC16C" />
      <path d="M160 141L165 169L174 173L166 177H154L147 173L156 169Z" fill="#FFE8A0" opacity=".66" />
      <path d="M132 192H188L194 201H126Z" fill="#6F512F" />
      <path d="M134 194H186" stroke="#2A3540" strokeWidth="3" />
      <path d="M129 204L143 218H177L191 204L182 202H138Z" fill="#F1C77A" />
      <path d="M145 220H175L183 229H137Z" fill="#982333" />
      <path d="M112 166L120 181M208 166L200 181" stroke="#FFE6A2" strokeOpacity=".45" strokeWidth="2.5" />
      <path d="M79 125v22M241 125v22" stroke="#FF8E76" strokeOpacity=".3" strokeWidth="3" />
      <path d="M68 129v29M252 129v29" stroke="#8B2231" strokeWidth="3" />
    </g>
  </g>;
}
