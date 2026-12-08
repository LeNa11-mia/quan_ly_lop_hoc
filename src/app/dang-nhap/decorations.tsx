export function CurtainHeader() {
  return (
    <header className="scene-curtain" aria-label="Rèm cửa sổ">
      <div className="scene-rod">
        <span className="scene-rod-finial"><i /></span>
        <div className="scene-rings" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => <span key={index} />)}
        </div>
        <span className="scene-rod-finial"><i /></span>
      </div>

      <div className="scene-curtain-fabric">
        <div className="scene-pleats" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => <span key={index} />)}
        </div>
        <div className="scene-brand">
          <span aria-hidden="true">✿</span>
          <span>Cửa Sổ Tri Thức</span>
          <span aria-hidden="true">✿</span>
        </div>
      </div>
      <div className="scene-valance" aria-hidden="true">
        <svg className="scene-valance-shadow" viewBox="0 0 1440 40" preserveAspectRatio="none">
          <path fill="currentColor" d="M0 5 C60 34 100 34 160 5 C220 34 260 34 320 5 C380 34 420 34 480 5 C540 34 580 34 640 5 C700 34 740 34 800 5 C860 34 900 34 960 5 C1020 34 1060 34 1120 5 C1180 34 1220 34 1280 5 C1340 34 1380 34 1440 5V0H0Z" />
        </svg>
      </div>
    </header>
  )
}

export function HangingDecor() {
  return (
    <div className="scene-hangers" aria-hidden="true">
      <div className="scene-garland">
        <span>🍃 <i>Nắng sớm nhẹ rơi</i></span>
        <b />
        <span className="scene-garland-rose"><i>Hoa khẽ đung đưa</i> 🌸</span>
      </div>
    </div>
  )
}

export function FloatingPetals() {
  return (
    <div className="scene-petals" aria-hidden="true">
      {['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'].map((petal) => (
        <svg className={`scene-petal scene-petal-${petal}`} key={petal} viewBox="0 0 30 30">
          <path d="M15 2C22 5 28 14 25 22c-3 6-13 6-19 0C1 16 8 4 15 2Z" />
        </svg>
      ))}
    </div>
  )
}

function SideVine({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={`scene-side-vine scene-side-vine-${side}`} viewBox="0 0 100 320" aria-hidden="true">
      <path className="scene-vine-stem" d={side === 'left' ? 'M-10 0Q40 80 20 160T50 320' : 'M110 0Q60 80 80 160T50 320'} />
      <path className="scene-vine-leaf" d={side === 'left' ? 'M25 70C50 60 45 40 20 50Z' : 'M75 70C50 60 55 40 80 50Z'} />
      <path className="scene-vine-leaf scene-vine-leaf-dark" d={side === 'left' ? 'M15 120C45 130 40 105 10 110Z' : 'M85 120C55 130 60 105 90 110Z'} />
      <path className="scene-vine-leaf" d={side === 'left' ? 'M30 190C55 180 50 160 25 170Z' : 'M70 190C45 180 50 160 75 170Z'} />
      <path className="scene-vine-leaf" d={side === 'left' ? 'M20 250C50 260 45 235 15 240Z' : 'M80 250C50 260 55 235 85 240Z'} />
      <g className="scene-vine-blossom" transform={side === 'left' ? 'translate(36 100)' : 'translate(64 100)'}>
        <circle r="8" /><circle className="scene-vine-center" r="3.2" />
      </g>
      {side === 'left' ? <g className="scene-vine-blossom" transform="translate(42 220)"><circle r="8" /><circle className="scene-vine-center" r="3.2" /></g> : (
        <g className="scene-grapes" transform="translate(65 215)">
          <circle cx="0" cy="0" r="5" /><circle cx="-6" cy="5" r="4.5" /><circle cx="6" cy="5" r="4.5" /><circle cy="11" r="4" />
        </g>
      )}
    </svg>
  )
}

function BottomVine({ side }: { side: 'left' | 'right' }) {
  const isLeft = side === 'left'
  return (
    <svg className={`scene-bottom-vine scene-bottom-vine-${side}`} viewBox="0 0 240 210" aria-hidden="true">
      <path className="scene-vine-stem" d={isLeft ? 'M-10 200Q80 190 130 130T170 30' : 'M250 200Q160 190 110 130T70 30'} />
      <path className="scene-vine-leaf" d={isLeft ? 'M40 185C30 205 55 205 50 182 45 168 28 172 40 185Z' : 'M200 185C210 205 185 205 190 182 195 168 212 172 200 185Z'} />
      <path className="scene-vine-leaf scene-vine-leaf-dark" d={isLeft ? 'M85 160C65 175 80 195 100 178 110 162 95 150 85 160Z' : 'M155 160C175 175 160 195 140 178 130 162 145 150 155 160Z'} />
      <path className="scene-vine-leaf" d={isLeft ? 'M125 130C145 142 150 120 138 110 122 98 114 118 125 130Z' : 'M115 130C95 142 90 120 102 110 118 98 126 118 115 130Z'} />
      <g className="scene-grapes" transform={isLeft ? 'translate(75 140)' : 'translate(165 140)'}>
        <circle r="6" /><circle cx={isLeft ? '9' : '-9'} cy="2" r="5.5" /><circle cx={isLeft ? '-6' : '6'} cy="4" r="5" /><circle cx={isLeft ? '3' : '-3'} cy="9" r="6" /><circle cx={isLeft ? '9' : '-9'} cy="13" r="5" /><circle cx={isLeft ? '3' : '-3'} cy="18" r="4.5" />
      </g>
      <g className="scene-vine-blossom" transform={isLeft ? 'translate(140 85)' : 'translate(100 85)'}>
        <circle r="11" /><circle className="scene-vine-center" r="5.5" />
      </g>
    </svg>
  )
}

export function BotanicalDecor() {
  return (
    <div className="scene-botanical" aria-hidden="true">
      <SideVine side="left" />
      <SideVine side="right" />
      <BottomVine side="left" />
      <BottomVine side="right" />
    </div>
  )
}

export function WindowFrameDecor() {
  return (
    <>
      <div className="scene-window-frame" aria-hidden="true">
        <div className="scene-window-inner" />
        <span className="scene-window-mullion scene-window-mullion-vertical" />
        <span className="scene-window-mullion scene-window-mullion-horizontal" />
      </div>
      <svg className="scene-window-plant scene-window-plant-left" viewBox="0 0 100 200" aria-hidden="true">
        <path className="scene-vine-stem" d="M20 0Q60 60 25 120T50 200" />
        <ellipse className="scene-vine-leaf" cx="28" cy="35" rx="16" ry="8" transform="rotate(-35 28 35)" />
        <ellipse className="scene-vine-leaf scene-vine-leaf-dark" cx="48" cy="70" rx="18" ry="9" transform="rotate(30 48 70)" />
        <ellipse className="scene-vine-leaf" cx="20" cy="105" rx="15" ry="8" transform="rotate(-25 20 105)" />
        <ellipse className="scene-vine-leaf scene-vine-leaf-dark" cx="42" cy="145" rx="17" ry="9" transform="rotate(40 42 145)" />
        <circle cx="24" cy="48" r="7" fill="#fcebf0" stroke="#f3adc2" strokeWidth="1.5" />
        <circle cx="24" cy="48" r="2.5" fill="#f59e0b" />
        <circle cx="44" cy="120" r="8" fill="#fcebf0" stroke="#f3adc2" strokeWidth="1.5" />
        <circle cx="44" cy="120" r="3" fill="#f59e0b" />
      </svg>
      <svg className="scene-window-plant scene-window-plant-right" viewBox="0 0 100 200" aria-hidden="true">
        <path className="scene-vine-stem" d="M80 0Q40 65 75 130T45 200" />
        <ellipse className="scene-vine-leaf scene-vine-leaf-dark" cx="70" cy="40" rx="17" ry="8" transform="rotate(35 70 40)" />
        <ellipse className="scene-vine-leaf" cx="50" cy="85" rx="19" ry="9" transform="rotate(-30 50 85)" />
        <ellipse className="scene-vine-leaf scene-vine-leaf-dark" cx="72" cy="135" rx="16" ry="8" transform="rotate(25 72 135)" />
        <g transform="translate(55 60)">
          <circle cx="14" cy="14" r="13" fill="#fb923c" />
          <circle cx="14" cy="14" r="11" fill="#ffedd5" />
          <circle cx="14" cy="14" r="9.5" fill="#f97316" />
          <path d="M14 4v20M4 14h20M7 7l14 14M7 21 21 7" stroke="#ffedd5" strokeWidth="1.2" />
          <circle cx="14" cy="14" r="2.5" fill="#ffedd5" />
        </g>
        <circle cx="55" cy="155" r="8" fill="#fcebf0" stroke="#e26d8b" strokeWidth="1.5" />
        <circle cx="55" cy="155" r="3" fill="#f59e0b" />
      </svg>
      <div className="scene-window-shelf" aria-hidden="true">
        <div className="scene-shelf-item scene-succulent">
          <svg viewBox="0 0 40 40" fill="none">
            <path d="m10 22 4 14h12l4-14Z" fill="#fcd34d" stroke="#d97706" strokeWidth="1.5" />
            <ellipse cx="20" cy="18" rx="6" ry="3" fill="#6ee7b7" stroke="#059669" />
            <ellipse cx="15" cy="19" rx="5" ry="3" transform="rotate(-25 15 19)" fill="#34d399" stroke="#059669" />
            <ellipse cx="25" cy="19" rx="5" ry="3" transform="rotate(25 25 19)" fill="#34d399" stroke="#059669" />
            <circle cx="20" cy="16" r="3" fill="#a7f3d0" />
          </svg>
          <i>sen đá đón nắng</i>
        </div>
        <div className="scene-shelf-item scene-tea">
          <i>trà hoa cúc ấm</i>
          <svg viewBox="0 0 40 40" fill="none">
            <path d="M10 24c0 8 4 11 10 11s10-3 10-11H10Z" fill="#bae6fd" stroke="#38bdf8" strokeWidth="1.5" />
            <path d="M30 26c3 0 5 2 5 4s-3 3-5 3" stroke="#38bdf8" strokeWidth="1.5" />
            <ellipse cx="20" cy="24" rx="10" ry="2" fill="#fef08a" />
            <path d="M16 19q2-5 0-9M22 18q-2-5 0-9" stroke="#fbcfe8" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </>
  )
}

export function CardBotanical() {
  return (
    <div className="scene-card-botanical" aria-hidden="true">
      <svg className="scene-card-sprig scene-card-sprig-tl" viewBox="0 0 140 140">
        <path className="scene-vine-stem" d="M-8 45C20 40 35 15 60 10S110 24 125 4" />
        <path className="scene-vine-leaf" d="M8 42C-4 28 12 18 22 28S18 48 8 42ZM38 24C30 10 48 4 54 16S48 34 38 24ZM74 12C68-2 86-6 92 6S84 22 74 12Z" />
        <path className="scene-vine-stem scene-twig" d="M32 40Q40 65 30 90" />
        <path className="scene-vine-leaf scene-vine-leaf-dark" d="M32 58C46 54 48 70 34 74ZM28 85C14 88 16 72 30 74Z" />
        <g className="scene-vine-blossom" transform="translate(52 28)"><circle r="10" /><circle className="scene-vine-center" r="3" /></g>
        <g className="scene-grapes" transform="translate(25 102)"><circle r="4.5" /><circle cx="7" cy="1" r="4" /><circle cx="-5" cy="3" r="4" /><circle cx="2" cy="8" r="4.2" /><circle cx="-2" cy="14" r="3.5" /></g>
      </svg>
      <svg className="scene-card-sprig scene-card-sprig-tr" viewBox="0 0 140 140">
        <path className="scene-vine-stem" d="M148 40C110 35 95 12 70 8S25 22 10 2" />
        <path className="scene-vine-leaf" d="M122 38C134 24 118 14 108 24S112 44 122 38ZM92 20C100 6 82 0 76 12S82 30 92 20ZM56 10C62-4 44-8 38 4S46 20 56 10Z" />
        <g className="scene-vine-blossom" transform="translate(78 24)"><circle r="9.5" /><circle className="scene-vine-center" r="2.8" /></g>
        <g className="scene-grapes" transform="translate(104 96)"><circle r="4.2" /><circle cx="-6" cy="1" r="3.8" /><circle cx="5" cy="3" r="3.8" /><circle cx="-2" cy="8" r="4" /><circle cx="2" cy="14" r="3.2" /></g>
      </svg>
      <svg className="scene-card-sprig scene-card-sprig-br" viewBox="0 0 110 110">
        <path className="scene-vine-stem" d="M118 70C95 75 80 95 55 98S15 88 0 104" />
        <path className="scene-vine-leaf" d="M88 78C98 66 84 56 76 66S80 84 88 78ZM58 88C66 76 50 70 44 80S50 96 58 88Z" />
        <g className="scene-vine-blossom" transform="translate(72 82)"><circle r="8" /><circle className="scene-vine-center" r="4" /></g>
        <g className="scene-grapes" transform="translate(32 92)"><circle r="4" /><circle cx="5" cy="2" r="3.5" /><circle cx="-4" cy="3" r="3.5" /><circle cx="1" cy="8" r="3.5" /></g>
      </svg>
    </div>
  )
}
