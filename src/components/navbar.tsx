import Link from "next/link"
import { auth } from "@/auth"
import { SignOut } from "./auth-buttons"

export default async function Navbar() {
    const session = await auth()

    return (
        <nav className="border-b p-4 bg-gray-50 flex justify-between items-center">
            <div className="flex gap-4">
                <Link href="/" className="font-bold text-lg">Dispute Agent</Link>
                {session && (
                    <>
                        <Link href="/dashboard" className="hover:underline">Dashboard</Link>
                        <Link href="/cases/create" className="hover:underline">New Case</Link>
                    </>
                )}
            </div>
            <div>
                {!session ? (
                    <Link href="/api/auth/signin" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                        Sign In
                    </Link>
                ) : (
                    <div className="flex gap-4 items-center">
                        <span className="text-sm text-gray-600">{session.user?.email}</span>
                        <SignOut className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300 text-sm" />
                    </div>
                )}
            </div>
        </nav>
    )
}
