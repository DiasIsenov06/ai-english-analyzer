/** A self-contained 2016-inspired sorcerer portrait, independent of personal avatar choices. */
type DoctorStrangeProps = { id: string };

export function DoctorStrangeDefs({ id }: DoctorStrangeProps) {
  return <>
    <linearGradient id={id + 'strangeCloak'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#CE4650" /><stop offset=".4" stopColor="#A92332" /><stop offset="1" stopColor="#621925" />
    </linearGradient>
    <linearGradient id={id + 'strangeTunic'} x1="0" y1="0" x2=".8" y2="1">
      <stop stopColor="#385F7A" /><stop offset=".5" stopColor="#234663" /><stop offset="1" stopColor="#152F46" />
    </linearGradient>
    <linearGradient id={id + 'strangeSkin'} x1=".1" y1="0" x2=".8" y2="1">
      <stop stopColor="#F7D7BC" /><stop offset=".6" stopColor="#EFC3A5" /><stop offset="1" stopColor="#D79F83" />
    </linearGradient>
    <linearGradient id={id + 'strangeGold'} x1="0" y1="0" x2=".75" y2="1">
      <stop stopColor="#E6CF8A" /><stop offset=".4" stopColor="#B39350" /><stop offset="1" stopColor="#806139" />
    </linearGradient>
  </>;
}

export default function AvatarDoctorStrange({ id }: DoctorStrangeProps) {
  return <g data-avatar-character="doctor_strange_2016" strokeLinejoin="round" strokeLinecap="round">
    <g data-character-part="cloak">
      <path d="M104 236 66 222Q32 235 25 278L17 364H303L295 278Q288 235 254 222L216 236Z" fill={'url(#' + id + 'strangeCloak)'} stroke="#4B1A29" strokeWidth="3" />
      <path d="M69 235Q40 278 41 361H22L29 280Q36 247 69 235Z" fill="#E35D61" opacity=".2" />
      <path d="M250 236Q272 280 269 363H300L292 282Q286 249 250 236Z" fill="#501625" opacity=".4" />
      <path d="M72 262Q57 310 60 361M248 262Q263 310 260 361" fill="none" stroke="#5E1B29" strokeWidth="3" />
      <path d="M73 258Q45 220 57 175Q85 182 111 226L121 252Z" fill={'url(#' + id + 'strangeCloak)'} stroke="#641C2B" strokeWidth="3" />
      <path d="M247 258Q275 220 263 175Q235 182 209 226L199 252Z" fill={'url(#' + id + 'strangeCloak)'} stroke="#641C2B" strokeWidth="3" />
      <path d="M59 181Q74 191 87 211L104 249 78 252Q61 219 59 181Z" fill="#681B2A" />
      <path d="M261 181Q246 191 233 211L216 249 242 252Q259 219 261 181Z" fill="#581A29" />
      <path d="M60 181Q88 194 107 230M260 181Q232 194 213 230" fill="none" stroke="#EC7D77" strokeOpacity=".55" strokeWidth="2.5" />
    </g>
    <g data-character-part="tunic">
      <path d="M115 239H205L236 272 224 364H96L84 272Z" fill={'url(#' + id + 'strangeTunic)'} stroke="#132D44" strokeWidth="3" />
      <path d="M122 234H198L202 273 178 287H142L118 273Z" fill="#17364F" />
      <path d="M128 246H192M126 254H194M125 263H195" stroke="#52758B" strokeOpacity=".5" strokeWidth="2" />
      <path d="M106 271 160 296 211 271 217 291 137 349 104 351Z" fill="#345B75" />
      <path d="M108 278 151 300M115 286 143 302M207 280 135 333M209 290 145 338" fill="none" stroke="#112E45" strokeOpacity=".6" strokeWidth="2.5" />
      <path d="M100 322 149 346 214 329 216 344 160 364 103 349Z" fill="#1A3A52" />
      <path d="M112 323 135 333M175 340 206 331M108 352 144 363" fill="none" stroke="#5A788E" strokeOpacity=".55" strokeWidth="2" />
      <path d="M99 345Q160 357 222 344L221 359Q160 372 98 360Z" fill="#4C3B35" stroke="#2D2A2D" strokeWidth="2" />
      <path d="M105 350Q160 361 215 349" fill="none" stroke="#937763" strokeWidth="1.5" />
      <rect x="179" y="349" width="20" height="12" rx="2" fill="#473B33" stroke="#AA8A55" strokeWidth="2" />
      <path d="M187 350v10" stroke="#AA8A55" strokeWidth="2" />
    </g>
    <path d="M128 231H192L197 262Q160 283 123 262Z" fill="#DBA98C" />
    <path d="M131 238Q160 259 189 238L188 253Q160 272 132 253Z" fill="#9F6957" opacity=".28" />
    <g data-character-part="collar">
      <path d="M76 224Q94 238 122 250L133 277 105 291 88 278 69 243Z" fill={'url(#' + id + 'strangeCloak)'} stroke="#641D2C" strokeWidth="2.5" />
      <path d="M244 224Q226 238 198 250L187 277 215 291 232 278 251 243Z" fill={'url(#' + id + 'strangeCloak)'} stroke="#641D2C" strokeWidth="2.5" />
      <path d="M77 233Q94 251 121 257L128 273 106 283 93 272Z" fill="#C43E47" />
      <path d="M243 233Q226 251 199 257L192 273 214 283 227 272Z" fill="#952433" />
      <path d="M75 229Q93 247 119 253M245 229Q227 247 201 253" fill="none" stroke="#F18A7E" strokeOpacity=".5" strokeWidth="2.2" />
      <circle cx="120" cy="268" r="5" fill={'url(#' + id + 'strangeGold)'} stroke="#755C3E" strokeWidth="1.5" />
      <circle cx="200" cy="268" r="5" fill={'url(#' + id + 'strangeGold)'} stroke="#755C3E" strokeWidth="1.5" />
    </g>
    <path d="M109 280 94 307 83 363H64Q67 313 87 278ZM211 280 226 307 237 363H256Q253 313 233 278Z" fill="#8B2330" />
    <path d="M101 284Q82 318 77 358M219 284Q238 318 243 358" fill="none" stroke="#D35456" strokeOpacity=".5" strokeWidth="2" />
    <g data-character-part="face">
      <ellipse cx="86" cy="172" rx="14" ry="24" fill="#DEAD91" /><ellipse cx="234" cy="172" rx="14" ry="24" fill="#D7A087" />
      <path d="M89 129Q88 77 160 73Q232 77 231 129L229 193Q223 219 201 241L177 259Q160 267 143 259L119 241Q97 219 91 193Z" fill={'url(#' + id + 'strangeSkin)'} stroke="#9D6B58" strokeOpacity=".25" strokeWidth="1.8" />
      <path d="M94 157 104 184 114 203 104 206 97 190ZM226 157 216 184 206 203 216 206 223 190Z" fill="#C68F75" opacity=".35" />
      <path d="M107 206Q115 225 132 234M213 206Q205 225 188 234" fill="none" stroke="#AF775F" strokeOpacity=".25" strokeWidth="2" />
      <path d="M99 145Q118 135 140 145L138 152Q118 144 101 152ZM221 145Q202 135 180 145L182 152Q202 144 219 152Z" fill="#332D2D" />
      <path d="M101 164Q117 151 137 163Q122 178 103 170ZM219 164Q203 151 183 163Q198 178 217 170Z" fill="#FCF5E9" />
      <ellipse cx="121" cy="164" rx="7" ry="9" fill="#647D83" /><ellipse cx="199" cy="164" rx="7" ry="9" fill="#647D83" />
      <ellipse cx="121" cy="164" rx="3.8" ry="6" fill="#252934" /><ellipse cx="199" cy="164" rx="3.8" ry="6" fill="#252934" />
      <circle cx="123" cy="161" r="1.9" fill="#FFFFFF" /><circle cx="201" cy="161" r="1.9" fill="#FFFFFF" />
      <path d="M101 164Q117 151 137 163M219 164Q203 151 183 163" fill="none" stroke="#5B4038" strokeWidth="2.7" />
      <path d="M107 180Q119 184 131 178M213 180Q201 184 189 178" fill="none" stroke="#B47E66" strokeOpacity=".4" strokeWidth="1.8" />
      <path d="M158 163 151 192Q156 200 168 194L165 190Z" fill="#CB9479" opacity=".75" />
      <path d="M161 166 162 186" stroke="#FFE6CE" strokeOpacity=".7" strokeWidth="3" />
      <path d="M151 194Q159 199 168 194" fill="none" stroke="#A46B58" strokeWidth="2" />
      <path d="M146 222Q160 227 174 221" fill="none" stroke="#90554B" strokeWidth="3" />
    </g>
    <g data-character-part="hair">
      <path d="M82 162Q68 126 80 93Q81 69 110 61Q130 36 158 47Q191 30 215 55Q243 61 243 93Q251 122 237 164L224 145 222 112Q195 107 176 84Q147 107 100 111L96 147Z" fill="#27272D" stroke="#1D2027" strokeWidth="2.5" />
      <path d="M95 102Q109 76 147 67Q178 57 199 61Q174 45 151 58Q117 52 96 81Z" fill="#454047" />
      <path d="M110 92Q145 70 182 68M137 88Q170 71 193 75M186 83Q202 97 220 100" fill="none" stroke="#5A5052" strokeOpacity=".65" strokeWidth="3" />
      <path d="M82 115 99 107 97 132 94 160 86 175 82 150Z" fill="#C5C6C3" />
      <path d="M238 115 221 107 223 132 226 160 234 175 238 150Z" fill="#C5C6C3" />
      <path d="M85 117 90 128 89 150M235 117 230 128 231 150" fill="none" stroke="#EFF0E9" strokeWidth="3" />
      <path d="M87 153 92 166M233 153 228 166" stroke="#85868A" strokeWidth="2" />
    </g>
    <g data-character-part="beard" fill="#302D30">
      <path d="M134 207Q146 200 158 207L160 210 162 207Q174 200 186 207L180 216Q170 213 161 213H159Q150 213 140 216Z" />
      <path d="M137 216 144 219 147 234Q160 241 173 234L176 219 183 216 179 238Q174 252 160 262Q146 252 141 238Z" />
      <path d="M154 229H166L164 237H156Z" />
      <path d="M146 239Q151 250 160 255Q169 250 174 239" fill="none" stroke="#5A4D48" strokeWidth="2" />
      <path d="M140 209 151 208M169 208 180 209" stroke="#63524B" strokeOpacity=".7" strokeWidth="1.4" />
    </g>
    <g data-character-part="amulet">
      <path d="M133 260Q135 287 160 304Q185 287 187 260" fill="none" stroke="#3D302D" strokeWidth="5" />
      <path d="M134 264Q140 287 155 298M186 264Q180 287 165 298" fill="none" stroke="#A0824D" strokeWidth="1.5" />
      <path d="M156 296H164L167 304H153Z" fill={'url(#' + id + 'strangeGold)'} stroke="#6F5533" strokeWidth="1.8" />
      <path d="M132 313Q160 282 188 313Q160 344 132 313Z" fill={'url(#' + id + 'strangeGold)'} stroke="#635035" strokeWidth="2.5" />
      <path d="M139 313Q160 293 181 313Q160 333 139 313Z" fill="#8B763F" stroke="#E2CA85" strokeWidth="1.5" />
      <path d="M144 313Q160 300 176 313Q160 326 144 313Z" fill="#2D5846" stroke="#D8B86B" strokeWidth="1.5" />
      <ellipse cx="160" cy="313" rx="6.5" ry="9" fill="#55A879" /><ellipse cx="160" cy="313" rx="2.4" ry="7" fill="#D3E7B5" />
      <path d="M143 305 145 309M150 300 151 305M160 298v5M170 300 169 305M177 305 175 309M143 321 146 318M151 326 152 322M160 328v-5M169 326 168 322M177 321 174 318" stroke="#E5D49A" strokeWidth="1.4" />
    </g>
  </g>;
}
