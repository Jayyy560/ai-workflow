import { auth } from "@/auth"
import prisma from "@/lib/prisma"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Case } from "@prisma/client"
import { GmailConnectButton } from "@/components/gmail-connect"

export default async function DashboardPage() {
    const session = await auth()

    if (!session) {
        redirect("/api/auth/signin")
    }

    // Fetch user to get ID (session only has email usually if using Credentials without callback customization)
    // Actually, standard Adapter session has userId. But safe to lookup.
    const user = await prisma.user.findUnique({
        where: { email: session.user?.email! },
        include: { accounts: true }
    })

    if (!user) {
        return <div>User not found.</div>
    }

    const isGmailConnected = user.accounts.some(acc => acc.provider === 'google')

    const cases = await prisma.case.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' }
    })

    return (
        <div className="max-w-4xl mx-auto py-10">
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-3xl font-bold">Your Disputes</h1>
                    <div className="mt-2">
                        <GmailConnectButton isConnected={isGmailConnected} />
                    </div>
                </div>
                <Link href="/cases/create" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                    + New Case
                </Link>
            </div>

            {cases.length === 0 ? (
                <div className="bg-white p-10 rounded-lg shadow text-center border">
                    <p className="text-gray-500 mb-4">You don't have any dispute cases yet.</p>
                    <Link href="/cases/create" className="text-blue-600 hover:underline">Start a case now</Link>
                </div>
            ) : (
                <div className="grid gap-4">
                    {cases.map((c: Case) => (
                        <Link key={c.id} href={`/cases/${c.id}`} className="block bg-white p-6 rounded-lg shadow border hover:shadow-md transition">
                            <div className="flex justify-between items-center">
                                <div>
                                    <h3 className="font-semibold text-lg">{c.type.replace(/_/g, ' ')}</h3>
                                    <p className="text-sm text-gray-500">{new Date(c.createdAt).toISOString().split('T')[0]}</p>
                                </div>
                                <span className={`px-3 py-1 rounded-full text-sm font-medium 
                              ${c.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                    {c.status}
                                </span>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
