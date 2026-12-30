import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const { findMany, groupBy } = vi.hoisted(() => ({ findMany: vi.fn(), groupBy: vi.fn() }))

// Replaces lib/prisma entirely, so no database client is ever created
vi.mock('@/lib/prisma', () => ({ default: { problem: { findMany, groupBy } } }))

const PAST = new Date('2000-01-01')
const FUTURE = new Date('2999-01-01')

// The other user has the most problems, so any "most active account" guess would pick them
const problems = [
  { user_id: 'owner', reviews: [{ next_review_date: PAST }] },
  { user_id: 'owner', reviews: [{ next_review_date: FUTURE }] },
  { user_id: 'other', reviews: [] },
  { user_id: 'other', reviews: [] },
  { user_id: 'other', reviews: [] },
]

const request = () =>
  new Request('http://localhost/api/now-brief', { headers: { 'x-api-key': 'test-secret' } })

describe('GET /api/now-brief', () => {
  beforeEach(() => {
    vi.stubEnv('NOW_BRIEF_SECRET', 'test-secret')
    groupBy.mockResolvedValue([{ user_id: 'other', _count: { id: 3 } }])
    findMany.mockImplementation(async ({ where }: { where: { user_id: string } }) =>
      problems.filter((p) => p.user_id === where.user_id)
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetAllMocks()
  })

  it("returns a 500, never another user's data, when NOW_BRIEF_USER_ID is missing", async () => {
    vi.stubEnv('NOW_BRIEF_USER_ID', undefined)

    const response = await GET(request())

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 500,
      body: { error: expect.any(String) },
    })
    expect(groupBy).not.toHaveBeenCalled()
    expect(findMany).not.toHaveBeenCalled()
  })

  it('counts only the due problems of the configured user', async () => {
    vi.stubEnv('NOW_BRIEF_USER_ID', 'owner')

    const response = await GET(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ dueToday: 1 })
  })
})
