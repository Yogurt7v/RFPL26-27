import type { CSSProperties } from 'react'

interface PageWatermarkProps {
  logos: string[]
  className?: string
}

export function PageWatermark({ logos, className = '' }: PageWatermarkProps) {
  if (logos.length === 0) return null

  return (
    <div className={`page-watermark ${className}`.trim()} aria-hidden="true">
      {logos.map((src, index) => (
        <img
          key={`${src}-${index}`}
          className={`page-watermark__emblem page-watermark__emblem--${index % 2 === 0 ? 'a' : 'b'}`}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ '--pw-i': index } as CSSProperties}
        />
      ))}
    </div>
  )
}
