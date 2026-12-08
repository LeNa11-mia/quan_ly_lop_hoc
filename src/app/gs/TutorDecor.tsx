export function TutorCurtain() {
  return (
    <header className="tutor-curtain" aria-hidden="true">
      <div className="tutor-curtain-rod">
        {Array.from({ length: 11 }, (_, index) => <span key={index} />)}
      </div>
      <div className="tutor-curtain-fabric">
        <div className="tutor-curtain-pleats" />
        <div className="tutor-curtain-brand"><span>✿</span> Cửa Sổ Tri Thức <span>✿</span></div>
      </div>
      <svg className="tutor-curtain-scallop" viewBox="0 0 1440 28" preserveAspectRatio="none">
        <path d="M0 0H1440V2C1380 24 1320 24 1260 2C1200 24 1140 24 1080 2C1020 24 960 24 900 2C840 24 780 24 720 2C660 24 600 24 540 2C480 24 420 24 360 2C300 24 240 24 180 2C120 24 60 24 0 2Z" />
      </svg>
    </header>
  )
}

export function TutorWindowScenery() {
  return (
    <div className="tutor-window-scene" aria-hidden="true">
      <span className="tutor-window-jamb tutor-window-jamb-left" />
      <span className="tutor-window-jamb tutor-window-jamb-right" />
      <span className="tutor-window-drape tutor-window-drape-left" />
      <span className="tutor-window-drape tutor-window-drape-right" />
      <svg className="tutor-wind-chime" viewBox="0 0 72 154" fill="none">
        <path d="M36 0v64M23 29h26M25 29c0 10-4 13-4 20s4 10 4 20M48 29c0 10 4 13 4 20s-4 10-4 20M36 64v74" stroke="#8fae9b" strokeWidth="1.5" />
        <path d="M36 64 21 75l15 11 15-11-15-11Z" fill="#e0f2fe" fillOpacity=".75" stroke="#9ac5cb" />
        <path d="M21 75v29M51 75v29M36 86v49" stroke="#9ac5cb" strokeWidth="1.2" />
        <path d="M17 104h8l-4 9-4-9ZM47 104h8l-4 9-4-9ZM32 135h8l-4 11-4-11Z" fill="#dff3ef" stroke="#9ac5cb" />
        <circle cx="36" cy="5" r="3" fill="#fce7f3" stroke="#dcaabb" />
      </svg>
    </div>
  )
}

export function TutorGarden() {
  return (
    <div className="tutor-garden" aria-hidden="true">
      <svg viewBox="0 0 1440 170" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="tutor-garden-glow" x1="720" y1="30" x2="720" y2="170" gradientUnits="userSpaceOnUse">
            <stop stopColor="#dff1e5" stopOpacity="0" />
            <stop offset="1" stopColor="#c5e5d2" stopOpacity=".78" />
          </linearGradient>
          <linearGradient id="tutor-moss-bed" x1="720" y1="108" x2="720" y2="170" gradientUnits="userSpaceOnUse">
            <stop stopColor="#79a98b" stopOpacity=".12" />
            <stop offset="1" stopColor="#47795d" stopOpacity=".55" />
          </linearGradient>
        </defs>
        <path d="M0 170V136C150 118 265 150 410 126C555 103 660 145 805 124C960 101 1090 142 1240 120C1320 108 1380 122 1440 113V170H0Z" fill="url(#tutor-garden-glow)" />
        <path d="M0 170C140 139 260 151 390 133C550 112 655 151 800 133C950 113 1090 146 1235 128C1320 118 1390 132 1440 121V170H0Z" fill="url(#tutor-moss-bed)" />
        <g fill="#47795d" opacity=".58">
          <path d="M0 170Q24 138 52 132Q34 152 30 170ZM28 170Q52 133 82 140Q58 155 50 170ZM170 170Q194 138 222 132Q204 152 200 170ZM198 170Q222 133 252 140Q228 155 220 170Z" />
          <path d="M350 170Q374 138 402 132Q384 152 380 170ZM378 170Q402 133 432 140Q408 155 400 170ZM530 170Q554 138 582 132Q564 152 560 170ZM558 170Q582 133 612 140Q588 155 580 170Z" />
          <path d="M710 170Q734 138 762 132Q744 152 740 170ZM738 170Q762 133 792 140Q768 155 760 170ZM890 170Q914 138 942 132Q924 152 920 170ZM918 170Q942 133 972 140Q948 155 940 170Z" />
          <path d="M1070 170Q1094 138 1122 132Q1104 152 1100 170ZM1098 170Q1122 133 1152 140Q1128 155 1120 170ZM1250 170Q1274 138 1302 132Q1284 152 1280 170ZM1278 170Q1302 133 1332 140Q1308 155 1300 170Z" />
        </g>
        <g className="tutor-garden-sway-left" stroke="#47795d" strokeLinecap="round" strokeWidth="2.5">
          <path d="M70 170C102 143 113 120 124 75" />
          <path d="M82 153C54 144 42 128 37 111M99 132C126 123 139 108 147 89M111 105C84 97 73 80 69 63" />
          <path d="M124 78C145 63 152 48 153 30" />
        </g>
        <g className="tutor-garden-sway-right" stroke="#47795d" strokeLinecap="round" strokeWidth="2.5">
          <path d="M1370 170C1338 143 1327 120 1316 75" />
          <path d="M1358 153C1386 144 1398 128 1403 111M1341 132C1314 123 1301 108 1293 89M1329 105C1356 97 1367 80 1371 63" />
          <path d="M1316 78C1295 63 1288 48 1287 30" />
        </g>
        <g className="tutor-garden-blossoms">
          <g transform="translate(40 111)"><circle r="11" fill="#f9a8d4" /><circle r="4" fill="#fbbf24" /></g>
          <g transform="translate(148 88)"><circle r="9" fill="#c4b5fd" /><circle r="3.5" fill="#fbbf24" /></g>
          <g transform="translate(69 63)"><circle r="8" fill="#bae6fd" /><circle r="3" fill="#fbbf24" /></g>
          <g transform="translate(1400 111)"><circle r="11" fill="#f9a8d4" /><circle r="4" fill="#fbbf24" /></g>
          <g transform="translate(1292 89)"><circle r="9" fill="#c4b5fd" /><circle r="3.5" fill="#fbbf24" /></g>
          <g transform="translate(1371 63)"><circle r="8" fill="#bae6fd" /><circle r="3" fill="#fbbf24" /></g>
        </g>
        <g fill="#7cae8c">
          <ellipse cx="82" cy="151" rx="12" ry="5" transform="rotate(28 82 151)" />
          <ellipse cx="98" cy="132" rx="12" ry="5" transform="rotate(-26 98 132)" />
          <ellipse cx="1358" cy="151" rx="12" ry="5" transform="rotate(-28 1358 151)" />
          <ellipse cx="1342" cy="132" rx="12" ry="5" transform="rotate(26 1342 132)" />
        </g>
      </svg>
    </div>
  )
}

export function TutorPetals() {
  const petals = [
    'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
    'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  ]
  return (
    <div className="tutor-petals" aria-hidden="true">
      {petals.map((petal) => (
        <span className={`tutor-petal tutor-petal-${petal}`} key={petal} />
      ))}
    </div>
  )
}

export function TutorWelcomeDecor() {
  return (
    <div className="tutor-welcome-decor" aria-hidden="true">
      <svg className="tutor-welcome-branch" viewBox="0 0 200 200" fill="none">
        <path d="M140 180C140 120 180 80 180 30" stroke="#234e38" strokeWidth="4" strokeLinecap="round" />
        <path d="M151 106C132 89 119 78 100 73M160 78C145 60 142 47 143 34M153 126C171 112 183 109 195 109" stroke="#234e38" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="123" cy="88" rx="19" ry="10" transform="rotate(35 123 88)" fill="#8fae9b" />
        <ellipse cx="142" cy="51" rx="17" ry="9" transform="rotate(57 142 51)" fill="#a9c8b2" />
        <ellipse cx="178" cy="109" rx="17" ry="9" transform="rotate(-18 178 109)" fill="#b8d5c4" />
        <g className="tutor-welcome-blossom" transform="translate(180 30)">
          <circle cx="0" cy="-9" r="7" fill="#fbcfe8" /><circle cx="8" cy="-4" r="7" fill="#f9a8d4" />
          <circle cx="6" cy="5" r="7" fill="#fbcfe8" /><circle cx="-5" cy="7" r="7" fill="#f9a8d4" />
          <circle cx="-9" cy="-2" r="7" fill="#fbcfe8" /><circle r="4" fill="#fbbf24" />
        </g>
      </svg>
      <svg className="tutor-welcome-petal petal-one" viewBox="0 0 24 24" fill="none"><path d="M12 3C15 7 19 8 19 12C19 16 15 17 12 21C9 17 5 16 5 12C5 8 9 7 12 3Z" fill="#fda4af" /></svg>
      <svg className="tutor-welcome-petal petal-two" viewBox="0 0 24 24" fill="none"><path d="M12 2C16 6 20 8 20 12C20 16 16 18 12 22C8 18 4 16 4 12C4 8 8 6 12 2Z" fill="#fbcfe8" /></svg>
      <svg className="tutor-welcome-sparkle" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0 14.6 9.4 24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6Z" /></svg>
    </div>
  )
}
