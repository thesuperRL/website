'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import CRLNode from './CRLNode'
import { socialLinks } from '../../config/social'

// ── Edit your bio here ──────────────────────────────────────────────────────
const BIO = `Edit this text in src/components/Orbit.tsx to describe yourself.`
// ────────────────────────────────────────────────────────────────────────────

const ORBIT_RADIUS = 140
const DURATION = '20s'
const NODE_CLS =
  'absolute flex flex-col items-center justify-center gap-0.5 w-16 h-16 rounded-full bg-void-800 border border-void-600 hover:bg-void-700 hover:border-void-400 text-slate-200 text-[10px] font-medium transition-colors'

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  )
}

function CodebergIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 3L2 21h20L12 3zm0 4.4L18.6 19H5.4L12 7.4z" />
    </svg>
  )
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  )
}

function ResumeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="16" y2="17" />
    </svg>
  )
}

function AboutIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 12c2.7 0 4-1.8 4-4s-1.3-4-4-4-4 1.8-4 4 1.3 4 4 4zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z" />
    </svg>
  )
}

const ICON: Record<string, React.ReactNode> = {
  github: <GitHubIcon />,
  codeberg: <CodebergIcon />,
  linkedin: <LinkedInIcon />,
  resume: <ResumeIcon />,
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const ALL_COUNT = socialLinks.length + 1 // +1 for About

function orbitPos(i: number) {
  const rad = (i / ALL_COUNT) * 2 * Math.PI - Math.PI / 2
  return {
    left: `calc(50% + ${ORBIT_RADIUS * Math.cos(rad)}px)`,
    top: `calc(50% + ${ORBIT_RADIUS * Math.sin(rad)}px)`,
    animation: `counter-spin ${DURATION} linear infinite`,
  }
}

export default function Orbit() {
  const router = useRouter()
  const [showBio, setShowBio] = useState(false)
  const containerSize = ORBIT_RADIUS * 2 + 80

  return (
    <div className="flex flex-col items-center gap-8">
      {/* Orbit container */}
      <div className="relative" style={{ width: containerSize, height: containerSize }}>

        {/* Spinning layer */}
        <div
          className="absolute inset-0"
          style={{ animation: `orbit-spin ${DURATION} linear infinite` }}
        >
          {/* Social link nodes */}
          {socialLinks.map((link, i) => (
            <a
              key={link.id}
              href={link.href}
              target={link.external ? '_blank' : undefined}
              rel={link.external ? 'noopener noreferrer' : undefined}
              aria-label={link.label}
              className={NODE_CLS}
              style={orbitPos(i)}
            >
              {ICON[link.id]}
              <span>{link.label}</span>
            </a>
          ))}

          {/* About node */}
          <button
            onClick={() => setShowBio(b => !b)}
            className={`${NODE_CLS} ${showBio ? 'border-violet-400 bg-void-700' : ''}`}
            style={orbitPos(socialLinks.length)}
          >
            <AboutIcon />
            <span>About</span>
          </button>
        </div>

        {/* Decorative ring */}
        <div
          className="absolute rounded-full border border-void-700/40 pointer-events-none"
          style={{
            width: ORBIT_RADIUS * 2 + 64,
            height: ORBIT_RADIUS * 2 + 64,
            left: `calc(50% - ${ORBIT_RADIUS + 32}px)`,
            top: `calc(50% - ${ORBIT_RADIUS + 32}px)`,
          }}
        />

        {/* CRL center — above the ring, pointer-events isolated so ring clicks pass through */}
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className="pointer-events-auto">
            <CRLNode onClick={() => router.push('/')} />
          </div>
        </div>
      </div>

      {/* Bio card — revealed when About is clicked */}
      {showBio && (
        <p className="max-w-xs text-center text-sm text-slate-300 bg-void-900 border border-void-700 rounded-xl px-6 py-4 leading-relaxed">
          {BIO}
        </p>
      )}
    </div>
  )
}
