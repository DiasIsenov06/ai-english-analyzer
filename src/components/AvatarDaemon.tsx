/** Open-faced tournament armour. The learner's own face is rendered between these layers. */
type LayerProps = { id: string };

export function DaemonDefs({ id }: LayerProps) {
  return <>
    <linearGradient id={id + 'daemonSteel'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#58616D" /><stop offset=".25" stopColor="#3B424C" /><stop offset=".66" stopColor="#20242B" /><stop offset="1" stopColor="#11151D" />
    </linearGradient>
    <linearGradient id={id + 'daemonPlate'} x1="0" y1="0" x2="1" y2=".8">
      <stop stopColor="#181D25" /><stop offset=".45" stopColor="#414953" /><stop offset=".56" stopColor="#333B45" /><stop offset="1" stopColor="#171C24" />
    </linearGradient>
    <linearGradient id={id + 'daemonWing'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#414A56" /><stop offset=".45" stopColor="#242C36" /><stop offset="1" stopColor="#0D1016" />
    </linearGradient>
    <linearGradient id={id + 'daemonRed'} x1="0" y1="0" x2="1" y2="1">
      <stop stopColor="#AE3547" /><stop offset=".5" stopColor="#751C2C" /><stop offset="1" stopColor="#370E1A" />
    </linearGradient>
  </>;
}

function Ruby({ x, y, small = false }: { x: number; y: number; small?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${small ? .65 : 1})`}>
    <path d="M0-6 5-2 4 4 0 7-4 4-5-2Z" fill="#0D1016" stroke="#69737E" strokeWidth="1.4" />
    <path d="m0-4 3 3-1 5-4-1-1-4Z" fill="#751C2C" />
    <path d="m0-4 2 2-3 3-2-2Z" fill="#AE3547" /><circle cx="-.8" cy="-2" r=".85" fill="#E17C83" />
  </g>;
}

function Wing({ id }: LayerProps) {
  return <g>
    <path d="M94 112C82 79 57 45 22 25Q32 42 24 57Q40 57 40 76Q56 75 61 94Q76 92 83 118Z" fill={'url(#' + id + 'daemonWing)'} stroke="#0D1016" strokeWidth="3.2" />
    <path d="M24 26Q70 49 94 110" fill="none" stroke="#929BA7" strokeWidth="3" />
    <path d="M27 32Q65 55 84 93L89 108Q62 72 28 59Q49 62 67 79Q48 56 27 32Z" fill="#4B5561" opacity=".3" />
    <path d="M27 56Q59 61 91 110M42 75Q68 77 91 110M62 93Q80 96 91 110" fill="none" stroke="#0A0E15" strokeWidth="5" />
    <path d="M27 54Q62 61 93 111M42 73Q70 79 92 111M62 91Q81 98 92 111" fill="none" stroke="#69737E" strokeWidth="2.2" />
    <path d="M84 107 93 97 103 112 98 130 83 120Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#10151D" strokeWidth="2" />
    <circle cx="92" cy="115" r="2.1" fill="#A0A8B1" />
  </g>;
}

export function DaemonBack({ id }: LayerProps) {
  return <g data-avatar-outfit="daemon-armor" strokeLinejoin="round" strokeLinecap="round">
    <g data-daemon-part="plume">
      <path d="M140 83C131 66 128 43 137 28Q145 13 164 10Q175 10 184 17L176 22Q187 23 193 29L182 37Q188 42 191 49L181 61 177 84Z" fill="#0D1016" stroke="#2B303A" strokeWidth="1.6" />
      <path d="M143 78Q131 55 138 34Q143 20 158 15Q145 31 145 49Q145 63 151 79ZM168 80Q174 58 178 42L187 31Q183 56 175 81Z" fill="#751C2C" />
      <path d="M139 65Q132 36 153 18M143 72Q134 35 163 13M148 77Q138 41 171 15M153 78Q143 42 178 20M159 80Q150 48 183 27M165 81Q162 52 185 36M173 77 183 50" fill="none" stroke="#57606C" strokeOpacity=".5" strokeWidth="1.2" />
      <path d="M140 72Q130 46 143 27M144 77Q135 45 155 23M149 79Q142 48 163 25M169 79Q175 58 181 46" fill="none" stroke="#AE3547" strokeOpacity=".8" strokeWidth="1.3" />
      <path d="M141 81Q127 112 130 147L139 134 143 146 151 120 176 90Z" fill="#171720" />
      <path d="M138 91Q128 119 133 137L141 123 148 100Z" fill="#751C2C" />
    </g>
    <g data-daemon-part="wings"><Wing id={id} /><g transform="translate(320 0) scale(-1 1)"><Wing id={id} /></g></g>
    <path d="M76 139Q65 73 119 61Q160 44 201 61Q255 73 244 139L237 203 83 203Z" fill="#121720" stroke="#69737E" strokeWidth="2" />
  </g>;
}

function DragonEtching({ x, y, scale = 1, flip = false }: { x: number; y: number; scale?: number; flip?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`} fill="none" stroke="#A0A8B1" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round" opacity=".75">
    <path d="M10 1 14-5 17-2 23-3 26 1 20 3 17 2Q8 7 12 15Q23 24 14 32Q6 39-7 31Q-16 24-9 19Q-4 16 0 20Q3 24-1 26" />
    <path d="M16 4Q5 4 6 14Q7 21 15 23M13 29Q3 32-4 26Q-7 22-4 21M8 12-4 3-11 3-5 8-12 11-4 12-8 18 5 16M-3 6 6 14M-5 11 6 14M10 19 3 22M10 20 12 26 17 28M15 11 22 13 24 10M18 13 20 18 25 18" />
    <path d="m10 5-4-3m2 7-5-1m4 6-4 1m8 8-3 3m7-1-2 4" strokeOpacity=".6" />
    <circle cx="19" cy="0" r=".7" fill="#A0A8B1" stroke="none" />
  </g>;
}

function Shoulder({ id }: LayerProps) {
  return <g>
    <path d="M87 250Q53 246 35 271L25 310 34 343 83 325 109 277Z" fill="#0D1016" />
    <path d="M43 299Q61 287 91 295L93 323 73 357 28 367 29 336Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#0D1016" strokeWidth="2.5" />
    <path d="M41 297Q58 290 92 295L89 318Q66 331 36 342L28 339 30 319Z" fill={'url(#' + id + 'daemonPlate)'} stroke="#751C2C" strokeWidth="2.3" />
    <path d="M45 271Q69 258 99 273L97 299Q69 313 32 322L29 312Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#0D1016" strokeWidth="2.7" />
    <path d="M44 268Q62 246 89 251L109 269 103 287Q70 299 35 303L31 292Z" fill={'url(#' + id + 'daemonPlate)'} stroke="#751C2C" strokeWidth="2.8" />
    <path d="M45 268Q65 251 87 254L105 269" fill="none" stroke="#A0A8B1" strokeWidth="2.2" />
    <path d="M34 301Q70 298 102 285M32 320Q70 310 96 298M30 339Q63 328 88 316" fill="none" stroke="#69737E" strokeWidth="1.8" />
    <g fill="none" stroke="#0D1016" strokeWidth="4">
      <path d="M51 269Q51 282 42 298M62 262Q63 279 52 297M74 258Q78 278 65 294M86 260Q92 279 80 290M98 272 92 286" />
      <path d="M43 307 36 317M57 303 48 314M71 299 62 310M85 295 76 305M38 328 32 336M53 324 44 332M68 319 58 328M81 315 73 323" />
    </g>
    <g fill="none" stroke="#8B95A1" strokeWidth="1.5">
      <path d="M49 268Q49 283 40 297M60 261Q61 279 50 296M72 258Q76 279 63 293M84 259Q90 279 78 289M96 271 90 285" />
      <path d="M41 306 34 316M55 302 46 313M69 298 60 309M83 294 74 304M36 327 30 335M51 323 42 331M66 318 56 327M79 314 71 322" />
    </g>
    <path d="M46 346 40 359M61 340 54 358M76 331 67 351" stroke="#69737E" strokeWidth="2" />
    <circle cx="36" cy="292" r="2" fill="#A0A8B1" /><circle cx="98" cy="279" r="2" fill="#A0A8B1" />
  </g>;
}

export function DaemonArmor({ id }: LayerProps) {
  return <g data-avatar-outfit="daemon-armor" data-daemon-part="armor" strokeLinejoin="round" strokeLinecap="round">
    <path d="M103 246Q60 250 38 280L28 360H292L282 280Q260 250 217 246Z" fill="#141820" />
    <path d="M96 258Q160 241 224 258L246 319 235 366H85L74 319Z" fill={'url(#' + id + 'daemonPlate)'} stroke="#0D1016" strokeWidth="3" />
    <path d="M99 280 112 319 101 358M221 280 208 319 219 358" fill="none" stroke="#69737E" strokeWidth="2" />
    <path d="M160 282 153 318 158 360H165L168 318Z" fill="#10151C" />
    <path d="M160 286 160 359" fill="none" stroke="#69737E" strokeWidth="1.9" />
    <path d="M113 340Q160 353 207 340L206 357Q160 369 114 357Z" fill="#20242B" stroke="#10151B" strokeWidth="2" />
    <path d="M116 341Q160 354 204 341" fill="none" stroke="#69737E" strokeWidth="1.4" />
    <g data-daemon-part="engravings"><DragonEtching x={129} y={305} scale={.9} /><DragonEtching x={191} y={305} scale={.9} flip /></g>
    <Ruby x={112} y={298} small /><Ruby x={208} y={298} small /><Ruby x={123} y={345} small /><Ruby x={197} y={345} small />
    <Shoulder id={id} /><g transform="translate(320 0) scale(-1 1)"><Shoulder id={id} /></g>
    <g data-daemon-part="gorget">
      <path d="M106 252Q160 276 214 252L222 277Q198 301 160 303Q122 301 98 277Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#10141C" strokeWidth="3" />
      <path d="M108 258Q160 279 212 258M104 280Q160 316 216 280" fill="none" stroke="#69737E" strokeWidth="2" />
      <path d="M113 244Q160 266 207 244L211 262Q160 287 109 262Z" fill="#20242B" stroke="#0D1016" strokeWidth="3" />
      <path d="M115 248Q160 269 205 248M112 260Q160 282 208 260" fill="none" stroke="#8A939E" strokeWidth="2" />
      <DragonEtching x={139} y={277} scale={.42} /><DragonEtching x={181} y={277} scale={.42} flip />
      <Ruby x={112} y={275} small /><Ruby x={208} y={275} small /><Ruby x={160} y={293} small />
      <circle cx="123" cy="263" r="1.9" fill="#A0A8B1" /><circle cx="197" cy="263" r="1.9" fill="#A0A8B1" />
    </g>
  </g>;
}

function CheekGuard({ id }: LayerProps) {
  return <g>
    <path d="M78 122 94 129 91 161 96 194 111 225 121 247Q91 247 78 220L71 174Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#0D1016" strokeWidth="3" />
    <path d="M77 158 90 164 94 186 101 204 80 194 74 180Z" fill={'url(#' + id + 'daemonPlate)'} stroke="#11151C" strokeWidth="2" />
    <path d="M80 194 101 204 109 221 87 215Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#11151C" strokeWidth="2" />
    <path d="M87 215 109 221 119 244Q99 241 91 228Z" fill={'url(#' + id + 'daemonPlate)'} stroke="#11151C" strokeWidth="2" />
    <path d="M78 159 90 164M80 193 99 201M87 214 108 219M92 231Q101 239 115 241" fill="none" stroke="#798490" strokeWidth="1.9" />
    <circle cx="80" cy="150" r="2.2" fill="#A0A8B1" /><circle cx="83" cy="186" r="1.8" fill="#A0A8B1" /><circle cx="91" cy="215" r="1.7" fill="#A0A8B1" />
  </g>;
}

export function DaemonHelmet({ id }: LayerProps) {
  return <g data-avatar-outfit="daemon-armor" data-daemon-part="helmet" strokeLinejoin="round" strokeLinecap="round">
    <CheekGuard id={id} /><g transform="translate(320 0) scale(-1 1)"><CheekGuard id={id} /></g>
    <path d="M75 147 75 114Q76 75 116 63L130 51 140 62 151 53 160 61 169 53 180 62 190 51 204 63Q244 75 245 114L245 147 229 130Q207 118 184 131L172 140H148L136 131Q113 118 91 130Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#10151D" strokeWidth="3.3" />
    <path d="M81 117Q82 82 120 70M200 70Q238 82 239 117" fill="none" stroke="#89939F" strokeWidth="2.7" />
    <path d="M87 126Q111 115 135 128M185 128Q209 115 233 126" fill="none" stroke="#929BA6" strokeWidth="2.6" />
    <path d="M114 83 126 66 136 75 143 65 160 73 177 65 184 75 194 66 206 83 199 99 180 114 170 140 160 151 150 140 140 114 121 99Z" fill={'url(#' + id + 'daemonPlate)'} stroke="#69737E" strokeWidth="1.8" />
    <path d="M160 65 148 80 149 102 143 117 153 138 160 146 167 138 177 117 171 102 172 80Z" fill={'url(#' + id + 'daemonSteel)'} stroke="#11151C" strokeWidth="2" />
    <path d="M160 69 155 83 157 106M160 69 166 83 164 106" fill="none" stroke="#929CA7" strokeWidth="2" />
    <path d="M116 90Q129 84 144 102L141 114 127 110 115 104 103 104Z" fill="#121720" stroke="#69737E" strokeWidth="2" />
    <path d="M204 90Q191 84 176 102L179 114 193 110 205 104 217 104Z" fill="#121720" stroke="#69737E" strokeWidth="2" />
    <path d="m114 105 19 2 6 7-12 1Z" fill={'url(#' + id + 'daemonRed)'} /><path d="m206 105-19 2-6 7 12 1Z" fill={'url(#' + id + 'daemonRed)'} />
    <path d="m119 107 9 1m64 0 9-1" stroke="#E18D92" strokeWidth="1.8" />
    <path d="M149 111q11 7 22 0M151 119q9 6 18 0M154 127q6 5 12 0M157 135h6" fill="none" stroke="#9AA3AD" strokeWidth="2" />
    <path d="m145 83-8-6-5 8m43-2 8-6 5 8M101 112l-9 5m127-5 9 5" fill="none" stroke="#A0A8B1" strokeOpacity=".55" strokeWidth="1.8" />
    <circle cx="82" cy="128" r="2" fill="#A0A8B1" /><circle cx="238" cy="128" r="2" fill="#A0A8B1" />
  </g>;
}
