import { lazy } from 'react'

// Loaded only when visited, so the home page does not carry the Markdown renderer.
export const DocsPage = lazy(() => import('../pages/DocsPage').then((module) => ({ default: module.DocsPage })))
export const PricingPage = lazy(() => import('../pages/MarkdownPages').then((module) => ({ default: module.PricingPage })))
export const SecurityPage = lazy(() => import('../pages/MarkdownPages').then((module) => ({ default: module.SecurityPage })))
export const ChangelogPage = lazy(() => import('../pages/ChangelogPage').then((module) => ({ default: module.ChangelogPage })))
export const PrivacyPage = lazy(() => import('../pages/PrivacyPage').then((module) => ({ default: module.PrivacyPage })))
