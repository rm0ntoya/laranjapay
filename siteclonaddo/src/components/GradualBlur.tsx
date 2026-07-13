import { useEffect, useRef, useState, useMemo, memo } from 'react'
import type { CSSProperties } from 'react'
import './GradualBlur.css'

type Position = 'top' | 'bottom' | 'left' | 'right'
type Curve = 'linear' | 'bezier' | 'ease-in' | 'ease-out' | 'ease-in-out'
type Target = 'parent' | 'page'
type Animated = boolean | 'scroll'

interface GradualBlurProps {
  position?: Position
  strength?: number
  height?: string
  width?: string
  divCount?: number
  exponential?: boolean
  curve?: Curve
  opacity?: number
  animated?: Animated
  duration?: string
  easing?: string
  hoverIntensity?: number
  target?: Target
  zIndex?: number
  onAnimationComplete?: () => void
  className?: string
  style?: CSSProperties
}

const CURVE_FUNCTIONS: Record<Curve, (p: number) => number> = {
  linear: (p) => p,
  bezier: (p) => p * p * (3 - 2 * p),
  'ease-in': (p) => p * p,
  'ease-out': (p) => 1 - Math.pow(1 - p, 2),
  'ease-in-out': (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
}

const getGradientDirection = (position: Position): string =>
  ({
    top: 'to top',
    bottom: 'to bottom',
    left: 'to left',
    right: 'to right',
  })[position] || 'to bottom'

function useIntersectionObserver(ref: React.RefObject<HTMLDivElement | null>, shouldObserve = false) {
  const [isVisible, setIsVisible] = useState(!shouldObserve)

  useEffect(() => {
    if (!shouldObserve || !ref.current) return

    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.1 })

    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref, shouldObserve])

  return isVisible
}

function GradualBlur({
  position = 'bottom',
  strength = 2,
  height = '6rem',
  width,
  divCount = 5,
  exponential = false,
  curve = 'linear',
  opacity = 1,
  animated = false,
  duration = '0.3s',
  easing = 'ease-out',
  hoverIntensity,
  target = 'parent',
  zIndex = 1000,
  onAnimationComplete,
  className = '',
  style = {},
}: GradualBlurProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [isHovered, setIsHovered] = useState(false)

  const isVisible = useIntersectionObserver(containerRef, animated === 'scroll')

  const blurDivs = useMemo(() => {
    const divs = []
    const increment = 100 / divCount
    const currentStrength = isHovered && hoverIntensity ? strength * hoverIntensity : strength

    const curveFunc = CURVE_FUNCTIONS[curve] || CURVE_FUNCTIONS.linear

    for (let i = 1; i <= divCount; i++) {
      let progress = i / divCount
      progress = curveFunc(progress)

      let blurValue: number
      if (exponential) {
        blurValue = Math.pow(2, progress * 4) * 0.0625 * currentStrength
      } else {
        blurValue = 0.0625 * (progress * divCount + 1) * currentStrength
      }

      const p1 = Math.round((increment * i - increment) * 10) / 10
      const p2 = Math.round(increment * i * 10) / 10
      const p3 = Math.round((increment * i + increment) * 10) / 10
      const p4 = Math.round((increment * i + increment * 2) * 10) / 10

      let gradient = `transparent ${p1}%, black ${p2}%`
      if (p3 <= 100) gradient += `, black ${p3}%`
      if (p4 <= 100) gradient += `, transparent ${p4}%`

      const direction = getGradientDirection(position)

      const divStyle: CSSProperties = {
        position: 'absolute',
        inset: '0',
        maskImage: `linear-gradient(${direction}, ${gradient})`,
        WebkitMaskImage: `linear-gradient(${direction}, ${gradient})`,
        backdropFilter: `blur(${blurValue.toFixed(3)}rem)`,
        WebkitBackdropFilter: `blur(${blurValue.toFixed(3)}rem)`,
        opacity,
        transition: animated && animated !== 'scroll' ? `backdrop-filter ${duration} ${easing}` : undefined,
      }

      divs.push(<div key={i} style={divStyle} />)
    }

    return divs
  }, [divCount, exponential, curve, opacity, isHovered, hoverIntensity, strength, position, animated, duration, easing])

  const containerStyle: CSSProperties = useMemo(() => {
    const isVertical = position === 'top' || position === 'bottom'
    const isHorizontal = position === 'left' || position === 'right'
    const isPageTarget = target === 'page'

    const baseStyle: CSSProperties = {
      position: isPageTarget ? 'fixed' : 'absolute',
      pointerEvents: hoverIntensity ? 'auto' : 'none',
      opacity: isVisible ? 1 : 0,
      transition: animated ? `opacity ${duration} ${easing}` : undefined,
      zIndex: isPageTarget ? zIndex + 100 : zIndex,
      ...style,
    }

    if (isVertical) {
      baseStyle.height = height
      baseStyle.width = width || '100%'
      baseStyle[position] = 0
      baseStyle.left = 0
      baseStyle.right = 0
    } else if (isHorizontal) {
      baseStyle.width = width || height
      baseStyle.height = '100%'
      baseStyle[position] = 0
      baseStyle.top = 0
      baseStyle.bottom = 0
    }

    return baseStyle
  }, [position, target, hoverIntensity, isVisible, animated, duration, easing, zIndex, style, height, width])

  useEffect(() => {
    if (isVisible && animated === 'scroll' && onAnimationComplete) {
      const ms = parseFloat(duration) * 1000
      const t = setTimeout(() => onAnimationComplete(), ms)
      return () => clearTimeout(t)
    }
  }, [isVisible, animated, onAnimationComplete, duration])

  return (
    <div
      ref={containerRef}
      className={`gradual-blur ${target === 'page' ? 'gradual-blur-page' : 'gradual-blur-parent'} ${className}`}
      style={containerStyle}
      onMouseEnter={hoverIntensity ? () => setIsHovered(true) : undefined}
      onMouseLeave={hoverIntensity ? () => setIsHovered(false) : undefined}
    >
      <div className="gradual-blur-inner" style={{ position: 'relative', width: '100%', height: '100%' }}>
        {blurDivs}
      </div>
    </div>
  )
}

export default memo(GradualBlur)
