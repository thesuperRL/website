/**
 * Category color + image configuration.
 *
 * Keys must match the slugified folder name inside your Obsidian vault
 * (lowercase, spaces → hyphens, special chars removed).
 * Example: folder "Programming Notes" → key "programming-notes"
 *
 * ── CMU brand colour reference ──────────────────────────────────────────
 * Core
 *   Carnegie Red   #C41230   (dominant brand colour)
 *   Iron Gray      #6D6E71
 *   Steel Gray     #E0E0E0
 *
 * Tartan palette (bold)
 *   Scots Rose     #EF3A47
 *   Gold Thread    #FDB515
 *   Green Thread   #009647
 *   Teal Thread    #008F91
 *   Blue Thread    #043673
 *   Highlands Sky  #007BC0
 *
 * Campus palette (softer)
 *   Hornbostel Teal  #1F4C4C
 *   Palladian Green  #719F94
 *   Weaver Blue      #182C4B
 *   Skibo Red        #941120
 * ────────────────────────────────────────────────────────────────────────
 */

import { profilePhoto } from './profileNode'

export interface CategoryConfig {
  /** Colour of the category node circle in the graph */
  nodeColor: string
  /** Colour of page-level nodes in the graph */
  pageColor: string
  /** Full-page background colour for the category listing + post pages */
  bgColor: string
  /** Primary text colour on category / post pages */
  textColor: string
  /** Accent colour used for links, tags, back-button, etc. */
  accentColor: string

  // ── Optional image fills ──────────────────────────────────────────────
  /**
   * Image URL (or absolute /public path) to texture-fill the category node.
   * The image is clipped to a circle.  Leave undefined for a flat colour fill.
   * Example: nodeImage: '/images/tartan.png'
   */
  nodeImage?: string
  /**
   * Image URL to fill page-level nodes that belong to this category.
   * Falls back to flat pageColor when undefined.
   */
  pageImage?: string
}

// ── Per-category configuration ────────────────────────────────────────────

export const categoryConfig: Record<string, CategoryConfig> = {
  // ── "courses" folder ─────────────────────────────────────────────────
  // Themed with CMU's Carnegie Red and supporting brand colours.
  courses: {
    nodeColor:   '#C41230',   // Carnegie Red
    pageColor:   '#EF3A47',   // Scots Rose
    bgColor:     '#160305',   // very dark red-tinted void
    textColor:   '#fde8ec',
    accentColor: '#EF3A47',   // Scots Rose
    nodeImage:   '/images/tartan.png',
  },

  // ── "category" folder (example/demo) ─────────────────────────────────
  category: {
    nodeColor:   '#7c3aed',
    pageColor:   '#a78bfa',
    bgColor:     '#0f0a2e',
    textColor:   '#ede9fe',
    accentColor: '#a78bfa',
  },

  // ── Starter templates for common CMU-colour categories ───────────────
  //
  research: {
    nodeColor:   '#043673',   // Blue Thread
    pageColor:   '#007BC0',   // Highlands Sky
    bgColor:     '#020d1c',
    textColor:   '#dbeafe',
    accentColor: '#007BC0',
  },
  //
  // projects: {
  //   nodeColor:   '#009647',   // Green Thread
  //   pageColor:   '#6ee7b7',
  //   bgColor:     '#011a0e',
  //   textColor:   '#d1fae5',
  //   accentColor: '#6ee7b7',
  // },
  //
  // notes: {
  //   nodeColor:   '#008F91',   // Teal Thread
  //   pageColor:   '#5eead4',
  //   bgColor:     '#011a1a',
  //   textColor:   '#ccfbf1',
  //   accentColor: '#5eead4',
  // },
  //
  // essays: {
  //   nodeColor:   '#FDB515',   // Gold Thread
  //   pageColor:   '#fde68a',
  //   bgColor:     '#1a1200',
  //   textColor:   '#fef9c3',
  //   accentColor: '#FDB515',
  // },
}

// ── Root-node (Ryan Li) configuration ────────────────────────────────────

/** Flat fill colour for the Ryan Li node (used when nodeImage is null). */
export const rootNodeColor = '#f8fafc'

/**
 * Optional image to texture-fill the Ryan Li node.
 * Uses the same photo as /about (see config/profileNode.ts).
 */
export const rootNodeImage: string | null = profilePhoto

// ── Fallback for unconfigured categories ─────────────────────────────────

export const defaultConfig: CategoryConfig = {
  nodeColor:   '#4f46e5',
  pageColor:   '#818cf8',
  bgColor:     '#0d0b1e',
  textColor:   '#e0e7ff',
  accentColor: '#818cf8',
}

/** Colour for root-level page nodes (vault-root .md files, not Ryan Li.md). */
export const rootPageColor = '#94a3b8'
