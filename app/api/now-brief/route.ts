import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(request: Request) {
  // 1. Check for the secret key in the request headers
  const apiKey = request.headers.get('x-api-key')
  const secret = process.env.NOW_BRIEF_SECRET

  // If the secret isn't set on the server, or the client provided the wrong key, block access
  if (!apiKey || !secret || apiKey !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. Determine the user ID to query. 
  // NOW_BRIEF_USER_ID must be set in your Vercel env variables. Never infer the account from
  // the data: signup is public, so any user could make their own account the one selected.
  const userId = process.env.NOW_BRIEF_USER_ID

  if (!userId) {
    return NextResponse.json({ error: 'NOW_BRIEF_USER_ID is not configured' }, { status: 500 })
  }

  // 3. Query all problems for this user to calculate how many are due today
  const allProblems = await prisma.problem.findMany({
    where: { user_id: userId },
    include: {
      reviews: {
        orderBy: { reviewed_at: 'desc' },
        take: 1,
      },
    },
  })

  const now = new Date()

  // A problem is due if it has never been reviewed, or if its next_review_date is in the past
  const dueProblemsCount = allProblems.filter((problem) => {
    if (problem.reviews.length === 0) return true
    const nextReview = problem.reviews[0].next_review_date
    return nextReview <= now
  }).length

  // 4. Return the brief
  return NextResponse.json({ dueToday: dueProblemsCount })
}
