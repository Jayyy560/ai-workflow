import { auth } from "@/auth"
import Link from "next/link"

export default async function Home() {
  const session = await auth()

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 text-center">
      <h1 className="text-4xl font-bold">Dispute Agent</h1>
      <p className="text-xl text-gray-600 max-w-md">
        Your digital agent for handling refunds and disputes.
        Currently supporting Spotify subscription refunds.
      </p>

      {session ? (
        <div className="flex gap-4">
          <Link href="/cases/create" className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold">
            Start New Case
          </Link>
          <Link href="/dashboard" className="px-6 py-3 bg-gray-100 text-gray-800 rounded-lg hover:bg-gray-200 font-semibold">
            View Dashboard
          </Link>
        </div>
      ) : (
        <div className="flex gap-4">
          <Link href="/api/auth/signin" className="px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-800 font-semibold">
            Sign In to Start
          </Link>
        </div>
      )}
    </div>
  )
}
