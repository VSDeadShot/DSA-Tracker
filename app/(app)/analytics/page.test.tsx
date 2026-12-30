import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AnalyticsPage from './page'

const { findMany, renderCharts } = vi.hoisted(() => ({ findMany: vi.fn(), renderCharts: vi.fn() }))

// Replaces lib/prisma entirely, so no database client is ever created
vi.mock('@/lib/prisma', () => ({ default: { problem: { findMany } } }))
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
  }),
}))
vi.mock('./AnalyticsCharts', () => ({
  default: (props: unknown) => {
    renderCharts(props)
    return null
  },
}))

const problem = (topic: string, confidence: number) => ({
  platform: 'leetcode',
  topic,
  reviews: [{ confidence }],
})

const originalKeys = Reflect.ownKeys(Object.prototype)

// Returns whatever was added to Object.prototype, and removes it
function cleanObjectPrototype() {
  const added = Reflect.ownKeys(Object.prototype).filter((key) => !originalKeys.includes(key))
  for (const key of added) Reflect.deleteProperty(Object.prototype, key)
  return added
}

describe('AnalyticsPage topic totals', () => {
  afterEach(() => {
    cleanObjectPrototype()
    vi.clearAllMocks()
  })

  it('does not pollute Object.prototype when a topic is "__proto__"', async () => {
    findMany.mockResolvedValue([problem('__proto__', 4)])

    await AnalyticsPage()

    // Clean up before asserting, so the test runner never works with a polluted prototype
    const added = cleanObjectPrototype()
    expect(added).toEqual([])
  })

  it('averages confidence per topic, weakest first', async () => {
    findMany.mockResolvedValue([problem('arrays', 5), problem('graphs', 2), problem('arrays', 4)])

    renderToStaticMarkup(await AnalyticsPage())

    expect(renderCharts).toHaveBeenCalledWith(
      expect.objectContaining({
        topicData: [
          { topic: 'Graphs', avgConfidence: 2 },
          { topic: 'Arrays', avgConfidence: 4.5 },
        ],
      })
    )
  })
})
