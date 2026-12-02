/** Raimi-inspired masked portrait. All layers belong to this one character. */
type SpiderManProps = { id: string };

const maskShape = 'M160 51C109 51 80 79 79 125L80 177Q83 222 119 243Q160 264 201 243Q237 222 240 177L241 125C240 79 211 51 160 51Z';
const redSuitShape = 'M120 230H200L212 249 233 269 218 304 205 323 204 364H116L115 323 102 304 87 269 108 249Z';
const maskRays = [
  'M160 163V48',
  'M160 163Q146 104 116 54',
  'M160 163Q118 121 86 81',
  'M160 163Q110 148 75 120',
  'M160 163Q115 170 75 169',
  'M160 163Q119 194 83 211',
  'M160 163Q140 218 116 250',
  'M160 163V261',
  'M160 163Q180 218 204 250',
  'M160 163Q201 194 237 211',
  'M160 163Q205 170 245 169',
  'M160 163Q210 148 245 120',
  'M160 163Q202 121 234 81',
  'M160 163Q174 104 204 54',
];

export function SpiderManDefs({ id }: SpiderManProps) {
  return <>
    <linearGradient id={id + 'spiderRed'} x1=".12" y1="0" x2=".88" y2="1">
      <stop stopColor="#E34B50" /><stop offset=".4" stopColor="#C82C3A" /><stop offset="1" stopColor="#8C1A29" />
    </linearGradient>
    <linearGradient id={id + 'spiderBlue'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#3064A5" /><stop offset=".5" stopColor="#214F91" /><stop offset="1" stopColor="#142E55" />
    </linearGradient>
    <linearGradient id={id + 'spiderLens'} x1=".2" y1="0" x2=".7" y2="1">
      <stop stopColor="#FFFFFF" /><stop offset=".6" stopColor="#F3F4F0" /><stop offset="1" stopColor="#C9D0D2" />
    </linearGradient>
    <radialGradient id={id + 'spiderVolume'} cx=".4" cy=".28" r=".8">
      <stop stopColor="#F06764" stopOpacity=".38" /><stop offset=".55" stopColor="#C82C3A" stopOpacity="0" /><stop offset="1" stopColor="#611725" stopOpacity=".5" />
    </radialGradient>
    <clipPath id={id + 'spiderMaskClip'}><path d={maskShape} /></clipPath>
    <clipPath id={id + 'spiderSuitClip'}><path d={redSuitShape} /></clipPath>
  </>;
}

function MaskWeb() {
  return <>
    {maskRays.map(path => <path key={path} d={path} />)}
    <ellipse cx="160" cy="163" rx="23" ry="28" />
    <ellipse cx="160" cy="163" rx="47" ry="54" />
    <ellipse cx="160" cy="163" rx="70" ry="79" />
    <ellipse cx="160" cy="163" rx="94" ry="104" />
  </>;
}

function ChestWeb() {
  return <>
    <path d="M160 234V365M141 238Q141 298 127 365M179 238Q179 298 193 365M122 244Q121 290 101 328M198 244Q199 290 219 328M104 253 91 290M216 253 229 290" />
    <path d="M101 250Q131 271 160 266Q189 271 219 250M91 272Q126 296 160 289Q194 296 229 272M98 298Q129 319 160 313Q191 319 222 298M109 324Q133 343 160 338Q187 343 211 324M113 349Q137 367 160 362Q183 367 207 349" />
  </>;
}

export default function AvatarSpiderMan({ id }: SpiderManProps) {
  return <g data-avatar-character="spiderman_raimi_2002" strokeLinecap="round" strokeLinejoin="round">
    <g data-character-part="suit">
      <path d="M119 238H201L237 251Q278 266 284 315L289 364H31L36 315Q42 266 83 251Z" fill={'url(#' + id + 'spiderBlue)'} stroke="#172C4C" strokeWidth="3.5" />
      <path d="M79 260Q55 278 51 314L48 362H34L39 316Q44 278 79 260Z" fill="#4E77AB" opacity=".35" />
      <path d="M242 259Q265 280 270 316L274 363H287L281 314Q274 275 242 259Z" fill="#102846" opacity=".62" />
      <path d="M82 283Q73 321 84 361M238 283Q247 321 236 361" fill="none" stroke="#142E55" strokeWidth="3" />
      <path d={redSuitShape} fill={'url(#' + id + 'spiderRed)'} stroke="#751F30" strokeWidth="3" />
      <path d="M111 248Q160 269 209 248L205 263Q160 284 115 263Z" fill="#761D2B" opacity=".35" />
      <g data-character-part="web" clipPath={'url(#' + id + 'spiderSuitClip)'} fill="none">
        <g stroke="#A7A9AF" strokeOpacity=".2" strokeWidth="3.5"><ChestWeb /></g>
        <g stroke="#313640" strokeWidth="2"><ChestWeb /></g>
      </g>
      <path d="M108 275 118 301M212 275 202 301" fill="none" stroke="#F47A72" strokeOpacity=".25" strokeWidth="3" />
      <g data-character-part="emblem" fill="#171B25" stroke="#171B25">
        <path d="M156 296 143 286 139 271M155 301 137 294 125 282M155 308 137 314 126 333M157 314 146 330 146 349M164 296 177 286 181 271M165 301 183 294 195 282M165 308 183 314 194 333M163 314 174 330 174 349" fill="none" strokeWidth="4.5" />
        <ellipse cx="160" cy="307" rx="7" ry="13" strokeWidth="1.5" /><ellipse cx="160" cy="291" rx="5" ry="5.5" strokeWidth="1" />
      </g>
    </g>
    <g data-character-part="mask">
      <path d={maskShape} fill={'url(#' + id + 'spiderRed)'} stroke="#5F2430" strokeWidth="3.5" />
      <g clipPath={'url(#' + id + 'spiderMaskClip)'}>
        <path d="M94 87Q79 155 94 200Q110 239 159 250Q116 253 91 219Q71 178 77 121Z" fill="#751B2A" opacity=".32" />
        <path d="M224 88Q239 147 224 197Q211 231 178 247Q224 238 237 206L248 139Z" fill="#631A2A" opacity=".35" />
        <ellipse cx="160" cy="173" rx="32" ry="50" fill={'url(#' + id + 'spiderVolume)'} />
        <g data-character-part="web" fill="none">
          <g transform="translate(-.6 -.6)" stroke="#C4C5CB" strokeOpacity=".3" strokeWidth="2.8"><MaskWeb /></g>
          <g stroke="#313640" strokeOpacity=".92" strokeWidth="2.1"><MaskWeb /></g>
        </g>
      </g>
      <path d="M104 78Q128 60 155 61" fill="none" stroke="#F8887A" strokeOpacity=".25" strokeWidth="4" />
      <g data-character-part="lenses">
        <path d="M89 116Q123 122 151 155Q150 184 130 191Q106 196 96 172Q87 151 89 116Z" fill="#313640" stroke="#171F2A" strokeWidth="2.5" />
        <path d="M231 116Q197 122 169 155Q170 184 190 191Q214 196 224 172Q233 151 231 116Z" fill="#313640" stroke="#171F2A" strokeWidth="2.5" />
        <path d="M96 127Q122 134 144 157Q141 178 127 182Q110 183 103 165Q97 151 96 127Z" fill={'url(#' + id + 'spiderLens)'} />
        <path d="M224 127Q198 134 176 157Q179 178 193 182Q210 183 217 165Q223 151 224 127Z" fill={'url(#' + id + 'spiderLens)'} />
        <path d="M101 135Q121 141 138 157M219 135Q199 141 182 157" fill="none" stroke="#FFFFFF" strokeOpacity=".8" strokeWidth="3" />
        <path d="M105 164Q112 180 127 179Q136 176 140 165M215 164Q208 180 193 179Q184 176 180 165" fill="none" stroke="#A7B0B7" strokeOpacity=".3" strokeWidth="2" />
        <path d="M90 118Q124 126 149 155M230 118Q196 126 171 155" fill="none" stroke="#A1A7AD" strokeOpacity=".7" strokeWidth="1.5" />
      </g>
    </g>
  </g>;
}
