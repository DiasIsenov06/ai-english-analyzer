/** A complete classic Heisenberg portrait with its own face, wardrobe and accessories. */
type HeisenbergProps = { id: string };

export function HeisenbergDefs({ id }: HeisenbergProps) {
  return <>
    <linearGradient id={id + 'heisenbergHat'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#3D4045" /><stop offset=".45" stopColor="#242629" /><stop offset="1" stopColor="#141517" />
    </linearGradient>
    <linearGradient id={id + 'heisenbergJacket'} x1="0" y1="0" x2=".85" y2="1">
      <stop stopColor="#434950" /><stop offset=".4" stopColor="#25282C" /><stop offset="1" stopColor="#161A20" />
    </linearGradient>
    <linearGradient id={id + 'heisenbergShirt'} x1=".1" y1="0" x2=".8" y2="1">
      <stop stopColor="#758064" /><stop offset=".45" stopColor="#536044" /><stop offset="1" stopColor="#38432F" />
    </linearGradient>
    <linearGradient id={id + 'heisenbergSkin'} x1=".1" y1="0" x2=".85" y2="1">
      <stop stopColor="#F0D0B2" /><stop offset=".55" stopColor="#E3B796" /><stop offset="1" stopColor="#C68E70" />
    </linearGradient>
    <linearGradient id={id + 'heisenbergLens'} x1="0" y1="0" x2=".65" y2="1">
      <stop stopColor="#303B41" /><stop offset=".6" stopColor="#171C20" /><stop offset="1" stopColor="#10151A" />
    </linearGradient>
  </>;
}

export default function AvatarHeisenberg({ id }: HeisenbergProps) {
  return <g data-avatar-character="heisenberg_classic" strokeLinejoin="round" strokeLinecap="round">
    <g data-character-part="jacket">
      <path d="M116 240H204L239 251Q277 264 284 309L290 364H30L36 309Q43 264 81 251Z" fill={'url(#' + id + 'heisenbergJacket)'} stroke="#121921" strokeWidth="3.5" />
      <path d="M83 258Q53 274 47 309L42 359M237 258Q267 274 273 309L278 359" fill="none" stroke="#71808B" strokeOpacity=".34" strokeWidth="3" />
      <path d="M69 285Q60 322 64 363M251 285Q260 322 256 363" fill="none" stroke="#151C24" strokeWidth="3" />
      <g data-character-part="shirt">
        <path d="M119 241H201L224 269 214 364H106L96 269Z" fill={'url(#' + id + 'heisenbergShirt)'} stroke="#303C2F" strokeWidth="2.5" />
        <path d="M128 233H192L197 263Q160 285 123 263Z" fill="#D7A584" />
        <path d="M131 239Q160 260 189 239L187 256Q160 276 133 256Z" fill="#AA785D" opacity=".35" />
        <path d="M117 244 158 272 139 293 110 268Z" fill="#7F896D" stroke="#47533E" strokeWidth="2" />
        <path d="M203 244 162 272 181 293 210 268Z" fill="#657254" stroke="#3E4B36" strokeWidth="2" />
        <path d="M120 249 152 272 139 285M200 249 168 272 181 285" fill="none" stroke="#ADB395" strokeOpacity=".45" strokeWidth="1.7" />
        <path d="M155 277H165V364H155Z" fill="#3E4D35" />
        <path d="M157 284v77" stroke="#7C8769" strokeWidth="1.5" />
        <circle cx="161" cy="300" r="2.7" fill="#B4B298" /><circle cx="161" cy="326" r="2.7" fill="#B4B298" /><circle cx="161" cy="352" r="2.7" fill="#B4B298" />
        <path d="M119 304 112 324M201 304 208 324M119 337 128 353M201 337 192 353" fill="none" stroke="#33422D" strokeOpacity=".6" strokeWidth="2" />
        <path d="M174 303h26v27h-26Z" fill="none" stroke="#3C4A33" strokeWidth="1.7" /><path d="M175 306h24" stroke="#8D9578" strokeOpacity=".45" strokeWidth="1.3" />
      </g>
      <path d="M107 242 118 273 109 295 103 364H72L78 300 86 265Z" fill={'url(#' + id + 'heisenbergJacket)'} stroke="#151C23" strokeWidth="2.5" />
      <path d="M213 242 202 273 211 295 217 364H248L242 300 234 265Z" fill={'url(#' + id + 'heisenbergJacket)'} stroke="#151C23" strokeWidth="2.5" />
      <path d="M106 245 88 265 104 281 115 273ZM214 245 232 265 216 281 205 273Z" fill="#42484E" />
      <path d="M106 248 113 271 104 278M214 248 207 271 216 278" fill="none" stroke="#8A949B" strokeOpacity=".45" strokeWidth="1.7" />
      <path d="M109 295 104 361M211 295 216 361" stroke="#70777C" strokeWidth="2" />
      <path d="M111 298 106 360M209 298 214 360" stroke="#ADB0AD" strokeOpacity=".55" strokeWidth="1.6" strokeDasharray="1.4 3.3" />
      <rect x="209" y="301" width="5.5" height="12" rx="1.8" fill="#919A9B" stroke="#313B42" strokeWidth="1" />
      <path d="M50 338 73 333M247 333 270 338" stroke="#727C82" strokeOpacity=".35" strokeWidth="2" />
    </g>
    <g data-character-part="face">
      <ellipse cx="84" cy="174" rx="15" ry="25" fill="#D6A17F" /><ellipse cx="236" cy="174" rx="15" ry="25" fill="#C89274" />
      <path d="M87 135C87 93 118 73 160 73C202 73 233 93 233 135L236 183Q236 216 216 239Q192 263 160 267Q128 263 104 239Q84 216 84 183Z" fill={'url(#' + id + 'heisenbergSkin)'} stroke="#9F6D54" strokeOpacity=".35" strokeWidth="1.8" />
      <path d="M87 151Q92 181 100 198L111 219 103 223Q87 201 87 180ZM233 151Q228 181 220 198L209 219 217 223Q233 201 233 180Z" fill="#B78164" opacity=".3" />
      <path d="M112 130Q160 120 208 130M126 139Q160 133 194 139" fill="none" stroke="#A8775D" strokeOpacity=".45" strokeWidth="2" />
      <path d="M145 145 149 150M175 145 171 150" stroke="#AA765B" strokeOpacity=".5" strokeWidth="1.6" />
      <path d="M99 191 110 199M221 191 210 199M105 200Q112 205 116 215M215 200Q208 205 204 215" fill="none" stroke="#A97358" strokeOpacity=".5" strokeWidth="1.8" />
      <path d="M159 163 151 188Q143 197 150 205Q158 212 170 206L175 200Q168 195 167 183L166 163Z" fill="#C88F70" />
      <path d="M159 169 155 190Q152 198 159 200L168 199" fill="none" stroke="#F5D2B1" strokeOpacity=".7" strokeWidth="3" />
      <path d="M151 204Q160 210 169 204" fill="none" stroke="#9E694F" strokeWidth="2.2" />
      <path d="M144 227Q160 225 176 227" fill="none" stroke="#835549" strokeWidth="3" />
      <path d="M144 232Q160 237 176 232" fill="none" stroke="#F1CCAB" strokeOpacity=".6" strokeWidth="1.8" />
    </g>
    <g data-character-part="beard">
      <path d="M130 209Q145 201 160 208Q175 201 190 209L186 220Q173 215 160 216Q147 215 134 220Z" fill="#5D5954" />
      <path d="M130 217 138 221 139 236Q160 250 181 236L182 221 190 217 190 236Q189 256 160 264Q131 256 130 236Z" fill="#5D5954" />
      <path d="M132 222 138 225 141 240 135 239ZM188 222 182 225 179 240 185 239Z" fill="#8C8780" />
      <path d="M140 246Q160 258 180 246L176 254Q160 263 144 254Z" fill="#AAA49B" />
      <path d="M135 211 146 208 151 212 138 214ZM185 211 174 208 169 212 182 214Z" fill="#9E978D" />
      <path d="M154 236H166L169 243Q160 248 151 243Z" fill="#726D66" />
      <path d="M145 248 149 253M155 251 156 256M165 251 164 256M175 248 171 253" stroke="#C2BBB0" strokeOpacity=".7" strokeWidth="1.3" />
    </g>
    <g data-character-part="hat">
      <path d="M90 116Q160 132 230 116L229 130Q160 145 91 130Z" fill="#7D5C4D" opacity=".3" />
      <path d="M64 108Q101 96 160 100Q219 96 256 108L254 119Q160 142 66 119Z" fill={'url(#' + id + 'heisenbergHat)'} stroke="#11161C" strokeWidth="3" />
      <path d="M93 66Q160 46 227 66L230 108Q160 127 90 108Z" fill={'url(#' + id + 'heisenbergHat)'} stroke="#11161C" strokeWidth="2.5" />
      <ellipse cx="160" cy="65" rx="67" ry="13" fill="#303235" stroke="#70757B" strokeWidth="1.8" />
      <ellipse cx="160" cy="65" rx="53" ry="7.5" fill="#222427" stroke="#15171B" strokeWidth="2" />
      <path d="M111 62Q158 53 208 63" fill="none" stroke="#5A5E62" strokeOpacity=".7" strokeWidth="1.5" />
      <path d="M92 93Q160 108 228 93L230 108Q160 126 90 108Z" fill="#0D1015" />
      <path d="M94 94Q160 109 226 94M69 118Q160 138 251 118" fill="none" stroke="#646B72" strokeOpacity=".65" strokeWidth="1.8" />
      <path d="M70 109Q83 106 90 108M230 108Q240 106 250 109" fill="none" stroke="#8B9399" strokeOpacity=".7" strokeWidth="2" />
      <path d="M208 96 219 94 221 107 210 110Z" fill="#23272C" stroke="#454C52" strokeWidth="1" />
    </g>
    <g data-character-part="glasses">
      <path d="M78 151 95 155M242 151 225 155" fill="none" stroke="#171C20" strokeWidth="6" />
      <path d="M94 149Q120 145 149 151L148 179Q145 192 120 193Q98 193 94 178Z" fill={'url(#' + id + 'heisenbergLens)'} stroke="#171C20" strokeWidth="5" />
      <path d="M226 149Q200 145 171 151L172 179Q175 192 200 193Q222 193 226 178Z" fill={'url(#' + id + 'heisenbergLens)'} stroke="#171C20" strokeWidth="5" />
      <path d="M149 158Q160 153 171 158" fill="none" stroke="#171C20" strokeWidth="6" />
      <path d="M101 154Q120 151 142 155M219 154Q200 151 178 155" fill="none" stroke="#7B858A" strokeOpacity=".55" strokeWidth="1.6" />
      <path d="m103 177 16-18 7 1-18 21ZM197 177l16-18 6 1-18 21Z" fill="#829198" opacity=".18" />
      <path d="M102 184Q121 190 141 182M218 184Q199 190 179 182" fill="none" stroke="#596770" strokeOpacity=".3" strokeWidth="1.5" />
      <circle cx="97" cy="155" r="1.3" fill="#B0B6B7" /><circle cx="223" cy="155" r="1.3" fill="#B0B6B7" />
    </g>
  </g>;
}
