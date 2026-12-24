export function BrandMark({ size = 38 }) {
  return <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="#19483B"/>
    <path d="M8 14.5 20 8l12 6.5L20 21 8 14.5Z" fill="#F4C982"/>
    <path d="M8 17.5 18.5 23.3V33L8 27V17.5Z" fill="#D79A4B"/>
    <path d="M32 17.5 21.5 23.3V33L32 27V17.5Z" fill="#F4C982"/>
    <path d="m15 11 12 6.5v5l-3 1.7v-5.1l-12-6.5" fill="#19483B"/>
  </svg>;
}
export function WarehouseArt() {
  return <svg className="warehouse-art" viewBox="0 0 440 260" role="img" aria-label="Illustration of stacked wholesale cartons">
    <defs>
      <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#7caa90" strokeOpacity=".19"/></pattern>
      <linearGradient id="glow" x2="1" y2="1"><stop stopColor="#416f59"/><stop offset="1" stopColor="#254e40"/></linearGradient>
    </defs>
    <rect x="25" y="12" width="390" height="235" rx="26" fill="url(#glow)"/>
    <rect x="25" y="12" width="390" height="235" rx="26" fill="url(#grid)"/>
    <path d="m54 213 161-70 174 72-162 36Z" fill="#173b30" opacity=".65"/>
    <g stroke="#76502e" strokeWidth="1.4" strokeLinejoin="round">
      <path d="m91 145 76-32 75 35-76 34Z" fill="#f0c988"/>
      <path d="m91 145 75 37v47l-75-38Z" fill="#c98d4c"/>
      <path d="m166 182 76-34v46l-76 35Z" fill="#dfab64"/>
      <path d="m122 132 75 36 14-6-75-36Z" fill="#fae0ae"/>
      <path d="m197 168 14-6v15l-14 6Z" fill="#efd095"/>
      <path d="m218 159 73-32 72 34-73 33Z" fill="#f4d29a"/>
      <path d="m218 159 72 35v39l-72-34Z" fill="#c68b4c"/>
      <path d="m290 194 73-33v39l-73 33Z" fill="#e3ae69"/>
      <path d="m247 146 72 35 14-6-72-35Z" fill="#fae0ae"/>
      <path d="m319 181 14-6v13l-14 6Z" fill="#efd095"/>
      <path d="m145 86 70-30 70 32-70 32Z" fill="#f5d39b"/>
      <path d="m145 86 70 34v49l-70-34Z" fill="#ca9051"/>
      <path d="m215 120 70-32v48l-70 33Z" fill="#e2ad67"/>
      <path d="m172 74 70 33 13-6-70-33Z" fill="#fae0ae"/>
      <path d="m242 107 13-6v16l-13 6Z" fill="#efd095"/>
    </g>
    <g fill="#76502e" opacity=".8"><path d="m102 163 25 12v12l-25-12Z"/><path d="m228 176 24 11v11l-24-11Z"/><path d="m155 103 23 11v12l-23-11Z"/></g>
    <g stroke="#e1c493" strokeWidth="2" strokeLinecap="round" opacity=".8">
      <path d="M340 66v14m-7-7h14M100 65v10m-5-5h10M374 112v8m-4-4h8"/>
    </g>
  </svg>;
}
