'use client'

import Link from 'next/link'
import { useState } from 'react'
import { profilePhoto, profileNodeCss, profileNodeStyle } from '../../config/profileNode'

interface Props {
  href?:            string
  onCenterClick?:   () => void
  hasProfilePhoto:  boolean
  ariaLabel:        string
  title?:           string
  fallbackLabel?:   string
  className?:       string
}

export default function ProfileCenterNode({
  href,
  onCenterClick,
  hasProfilePhoto,
  ariaLabel,
  title,
  fallbackLabel = 'RL',
  className = '',
}: Props) {
  const [photoFailed, setPhotoFailed] = useState(!hasProfilePhoto)
  const showPhoto = hasProfilePhoto && !photoFailed

  const sharedClass =
    `relative z-30 flex items-center justify-center overflow-hidden transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400 ${className}`

  const inner = showPhoto ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={profilePhoto}
      alt=""
      className="h-full w-full object-cover"
      onError={() => setPhotoFailed(true)}
    />
  ) : (
    <span
      className="text-4xl font-semibold tracking-tight"
      style={{ color: profileNodeStyle.fallbackTextColor }}
    >
      {fallbackLabel}
    </span>
  )

  if (onCenterClick) {
    return (
      <button
        type="button"
        aria-label={ariaLabel}
        title={title}
        onClick={onCenterClick}
        className={sharedClass}
        style={profileNodeCss}
      >
        {inner}
      </button>
    )
  }

  return (
    <Link
      href={href ?? '/'}
      aria-label={ariaLabel}
      title={title}
      className={sharedClass}
      style={profileNodeCss}
    >
      {inner}
    </Link>
  )
}
