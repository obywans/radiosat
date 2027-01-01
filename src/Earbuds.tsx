/** The picture of the player. The sound waves at both sides move while the station sounds. */
const PICTURE = `${import.meta.env.BASE_URL}img/earbuds.jpg`
const WIDTH = 1160, HEIGHT = 620
/** Parts of the picture that hold only waves: position and width. */
const SIDES = [[0, 198], [964, 196]] as const

export function Earbuds({ playing }: { playing: boolean }) {
  return (
    <svg className={`earbuds ${playing ? 'on' : ''}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      <image href={PICTURE} width={WIDTH} height={HEIGHT} />
      {SIDES.map(([x, width]) => (
        <g key={x}>
          <rect x={x} width={width} height={HEIGHT} fill="#000" />
          <g className="waves">
            <svg x={x} width={width} height={HEIGHT} viewBox={`${x} 0 ${width} ${HEIGHT}`}><image href={PICTURE} width={WIDTH} height={HEIGHT} /></svg>
          </g>
        </g>
      ))}
    </svg>
  )
}
