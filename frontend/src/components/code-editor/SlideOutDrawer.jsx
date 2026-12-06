import React, { useState, useEffect, useId, useRef } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

/**
 * SlideOutDrawer - Smooth sliding drawer component for code editor outputs
 * Features smooth animations, theme awareness, and proper accessibility
 */
const SlideOutDrawer = ({
  isOpen = false,
  onToggle = () => {},
  title = "Output",
  children,
  className = "",
  headerClassName = "",
  contentClassName = "",
  animationDuration = 300
}) => {
  const contentRef = useRef(null)
  // A page can show several drawers; each needs its own id.
  const contentId = useId()
  const [maxHeight, setMaxHeight] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)

  // Calculate content height for smooth animation
  useEffect(() => {
    if (contentRef.current) {
      const height = contentRef.current.scrollHeight
      setMaxHeight(height)
    }
  }, [children, isOpen])

  // Handle animation states
  useEffect(() => {
    if (isOpen) {
      setIsAnimating(true)
      const timer = setTimeout(() => {
        setIsAnimating(false)
      }, animationDuration)
      return () => clearTimeout(timer)
    } else {
      setIsAnimating(true)
      const timer = setTimeout(() => {
        setIsAnimating(false)
      }, animationDuration - 50) // Slightly shorter for close animation
      return () => clearTimeout(timer)
    }
  }, [isOpen, animationDuration])

  return (
    <div className={`slide-out-drawer ${className}`}>
      {/* Drawer Header */}
      <button
        onClick={onToggle}
        className={`w-full flex items-center justify-between px-4 py-3 text-sm font-medium transition-colors duration-200 rounded-t-lg bg-chip hover:bg-wash-strong text-strong border border-chip-edge ${headerClassName}`}
        aria-expanded={isOpen}
        aria-controls={contentId}
      >
        <span>{title}</span>
        <div className="flex items-center space-x-2">
          {isAnimating && (
            <div className="w-2 h-2 rounded-full animate-pulse bg-accent" />
          )}
          {isOpen ? (
            <ChevronDown className={`h-4 w-4 transition-transform duration-${animationDuration} transform`} />
          ) : (
            <ChevronRight className={`h-4 w-4 transition-transform duration-${animationDuration} transform`} />
          )}
        </div>
      </button>
      
      {/* Drawer Content */}
      <div
        className={`overflow-hidden transition-all duration-${animationDuration} ease-out border-l border-r border-b border-edge-strong bg-panel`}
        style={{
          maxHeight: isOpen ? `${maxHeight}px` : '0px',
          opacity: isOpen ? 1 : 0
        }}
        id={contentId}
        aria-hidden={!isOpen}
      >
        <div
          ref={contentRef}
          className={`px-4 py-3 transition-opacity duration-200 ${
            isOpen ? 'opacity-100' : 'opacity-0'
          } ${contentClassName}`}
          style={{
            transitionDelay: isOpen ? `${animationDuration * 0.3}ms` : '0ms'
          }}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

export default SlideOutDrawer