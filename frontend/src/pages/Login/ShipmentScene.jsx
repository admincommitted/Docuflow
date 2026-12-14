import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import AirScene from './scenes/AirScene'
import RoadScene from './scenes/RoadScene'
import SeaScene from './scenes/SeaScene'
import './loginScene.css'

const SLIDES = [
  {
    key: 'sea',
    title: 'Sea freight',
    text: 'Bills of entry and shipping bills, followed from the port.',
    Scene: SeaScene,
  },
  {
    key: 'road',
    title: 'Road transport',
    text: 'Delivery challans and gate passes, from the port to the door.',
    Scene: RoadScene,
  },
  { key: 'air', title: 'Air cargo', text: 'MAWB / HAWB, airport labels and IGM in one place.', Scene: AirScene },
]
const SLIDE_MS = 7000

/** Left side of the login page: sea, road and air scenes in turn, each one moving. */
export default function ShipmentScene({ className }) {
  const [active, setActive] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setActive((index) => (index + 1) % SLIDES.length), SLIDE_MS)
    return () => clearInterval(timer)
  }, [active])

  const slide = SLIDES[active]
  return (
    <section className={cn('login-showcase', className)}>
      {SLIDES.map(({ key, Scene }, index) => (
        <div key={key} className="sc-slide" data-active={index === active} aria-hidden="true">
          <Scene />
        </div>
      ))}
      <div className="sc-caption">
        <div key={slide.key} className="sc-caption-text">
          <h2>{slide.title}</h2>
          <p>{slide.text}</p>
        </div>
        <div className="sc-dots">
          {SLIDES.map(({ key, title }, index) => (
            <button
              key={key}
              type="button"
              aria-label={`Show ${title}`}
              aria-current={index === active}
              className="sc-dot"
              onClick={() => setActive(index)}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
