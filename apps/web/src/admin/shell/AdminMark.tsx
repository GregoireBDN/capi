import { cn } from '@capi/ui'

/** « Capı », the letters of the app's logo (`public/brand/capi-nom.svg`). */
const LETTERS =
  'M259 10Q204 10 161 -14Q118 -38 89 -85Q60 -132 45 -201Q30 -270 30 -360Q30 -450 45 -519Q60 -588 90 -635Q119 -682 162 -706Q206 -730 262 -730Q330 -730 378 -696Q425 -661 450 -596Q475 -531 475 -437H335Q335 -531 316 -574Q297 -618 259 -618Q230 -618 211 -594Q192 -569 183 -514Q174 -458 174 -364Q174 -270 184 -212Q193 -154 212 -128Q231 -102 259 -102Q296 -102 315 -147Q334 -192 334 -283H475Q475 -191 450 -126Q424 -60 376 -25Q327 10 259 10ZM751 0Q744 -18 742 -40Q739 -61 739 -85H735V-356Q735 -391 726 -406Q716 -420 695 -420Q674 -420 663 -404Q652 -388 652 -356H531Q531 -427 578 -474Q625 -520 705 -520Q783 -520 825 -478Q867 -436 867 -360V-85Q867 -64 870 -42Q872 -21 879 0ZM629 10Q583 10 552 -25Q521 -60 521 -121Q521 -176 545 -212Q569 -249 632 -281L769 -351V-248L712 -217Q680 -200 666 -180Q653 -161 653 -137Q653 -114 664 -102Q675 -90 693 -90Q711 -90 723 -100Q735 -111 735 -127L744 -72Q728 -29 699 -10Q670 10 629 10ZM1186 10Q1142 10 1105 -19Q1068 -48 1060 -102H1075V205H937V-510H1070V-411L1062 -412Q1072 -464 1108 -492Q1145 -520 1193 -520Q1241 -520 1276 -489Q1310 -458 1328 -400Q1347 -343 1347 -262Q1347 -179 1327 -118Q1307 -56 1271 -23Q1235 10 1186 10ZM1137 -100Q1170 -100 1188 -138Q1205 -177 1205 -257Q1205 -337 1188 -374Q1171 -410 1138 -410Q1105 -410 1088 -372Q1070 -333 1070 -253Q1070 -174 1087 -137Q1104 -100 1137 -100ZM1402 0V-510H1540V0Z'

const SIZES = {
  header: 'h-8 translate-y-[6%]',
  // The letters as tall as in Capi's own header.
  column: 'h-[47px] translate-y-[6%]',
  page: 'h-15 [@media(max-height:700px)]:h-11',
}

/**
 * « Capi » with a crown for the dot of its « i » (#1682, the owner's pick of
 * 2026-12-29, « admin » left out as one word too many): a phone's header, a
 * computer's column, the sign-in page.
 */
export function AdminBrand({ size }: { size: keyof typeof SIZES }) {
  return (
    <svg
      role="img"
      aria-label="Capi, admin"
      viewBox="28 -814 1594 1021"
      className={cn('w-auto shrink-0', SIZES[size])}
    >
      <path className="fill-foreground" d={LETTERS} />
      <g transform="translate(1316.3 -824.5) scale(9.667)">
        <Crown />
      </g>
    </svg>
  )
}

/** On a 32 grid; alone, it is the site's icon (`public-admin/icons/admin.svg`). */
function Crown() {
  return (
    <g className="fill-primary">
      <path
        className="stroke-primary"
        strokeWidth="2.4"
        strokeLinejoin="round"
        d="M4 11.2L10.6 15.6L16 7.4L21.4 15.6L28 11.2L25.9 21H6.1z"
      />
      <circle cx="3.6" cy="9.4" r="2.6" />
      <circle cx="16" cy="5.4" r="2.9" />
      <circle cx="28.4" cy="9.4" r="2.6" />
      <rect x="4.9" y="24.4" width="22.2" height="4" rx="2" />
    </g>
  )
}
