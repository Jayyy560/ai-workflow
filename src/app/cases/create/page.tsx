"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useRouter } from "next/navigation"
import { useState, useEffect } from "react"
import Link from "next/link"

const createCaseSchema = z.object({
    serviceName: z.string().min(1, "Service name is required"),
    description: z.string().min(10, "Please provide a description"),
    jurisdiction: z.string().optional(),
    isAutonomous: z.boolean().optional(),

    // Amazon specific
    orderId: z.string().optional(),
    itemValue: z.string().optional(), // Receive as string, parse later
    deliveryStatus: z.enum(["DELIVERED", "IN_TRANSIT", "DELAYED", "LOST"]).optional(),
    promisedDate: z.string().optional(),
}).refine(data => {
    if (data.serviceName === "Amazon") {
        return !!data.orderId && !!data.itemValue && !!data.deliveryStatus && !!data.promisedDate
    }
    return true
}, {
    message: "All Amazon order details are required",
    path: ["orderId"] // Highlight orderId on error
})

type CreateCaseValues = z.infer<typeof createCaseSchema>

export default function CreateCasePage() {
    const router = useRouter()
    const [error, setError] = useState<string>("")
    const [loading, setLoading] = useState(false)

    const {
        register,
        handleSubmit,
        watch,
        setValue,
        formState: { errors },
    } = useForm<CreateCaseValues>({
        resolver: zodResolver(createCaseSchema),
        defaultValues: {
            serviceName: "Spotify",
            jurisdiction: "IN", // Default to India
            isAutonomous: true,
        }
    })

    const selectedService = watch("serviceName")

    const onSubmit = async (data: CreateCaseValues) => {
        setLoading(true)
        setError("")

        try {
            // Prepare metadata
            let caseMetadata = undefined
            if (data.serviceName === "Amazon") {
                caseMetadata = {
                    orderId: data.orderId,
                    itemValue: parseFloat(data.itemValue || "0"),
                    deliveryStatus: data.deliveryStatus,
                    promisedDate: data.promisedDate
                }
            }

            const payload = {
                serviceName: data.serviceName,
                description: data.description,
                jurisdiction: data.jurisdiction,
                isAutonomous: data.isAutonomous,
                caseMetadata
            }

            const res = await fetch("/api/cases", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            if (!res.ok) {
                const json = await res.json()
                throw new Error(json.error || "Failed to create case")
            }

            const newCase = await res.json()
            router.push(`/cases/${newCase.id}`)
            router.refresh()
        } catch (err: any) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="max-w-2xl mx-auto py-10">
            <Link href="/dashboard" className="text-blue-600 hover:underline mb-4 inline-block">&larr; Back to Dashboard</Link>
            <h1 className="text-3xl font-bold mb-6">Start a New Dispute</h1>
            <div className="bg-white p-6 rounded-lg shadow border">

                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded mb-4">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium mb-1">Service</label>
                        <select
                            {...register("serviceName")}
                            className="w-full p-2 border rounded bg-white"
                        >
                            <option value="Spotify">Spotify (Subscription Refund)</option>
                            <option value="Amazon">Amazon (Order Dispute)</option>
                        </select>
                    </div>

                    {selectedService === "Amazon" && (
                        <div className="p-4 bg-orange-50 border border-orange-100 rounded-md space-y-4 animate-in fade-in slide-in-from-top-4">
                            <h3 className="font-semibold text-orange-900">Amazon Order Details</h3>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-orange-800 mb-1">Order ID</label>
                                    <input {...register("orderId")} className="w-full p-2 border border-orange-200 rounded text-sm" placeholder="111-2223333-4445555" />
                                    {errors.orderId && <p className="text-red-500 text-xs">{errors.orderId.message}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-orange-800 mb-1">Item Value (₹)</label>
                                    <input {...register("itemValue")} type="number" step="0.01" className="w-full p-2 border border-orange-200 rounded text-sm" placeholder="0.00" />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-orange-800 mb-1">Current Status</label>
                                    <select {...register("deliveryStatus")} className="w-full p-2 border border-orange-200 rounded text-sm bg-white">
                                        <option value="">Select status...</option>
                                        <option value="DELIVERED">Marked as Delivered</option>
                                        <option value="IN_TRANSIT">In Transit (Late)</option>
                                        <option value="DELAYED">Delayed</option>
                                        <option value="LOST">Lost / Unknown</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-orange-800 mb-1">Promised Date</label>
                                    <input {...register("promisedDate")} type="date" className="w-full p-2 border border-orange-200 rounded text-sm" />
                                </div>
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium mb-1">Description</label>
                        <textarea
                            {...register("description")}
                            className="w-full p-2 border rounded h-32"
                            placeholder={selectedService === "Amazon" ? "I ordered a headset but received an empty box..." : "I cancelled my subscription but was charged again..."}
                        />
                        {errors.description && <p className="text-red-500 text-sm">{errors.description.message}</p>}
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Jurisdiction (Consumer Rights Context)</label>
                        <select
                            {...register("jurisdiction")}
                            className="w-full p-2 border rounded bg-white text-gray-700"
                        >
                            <option value="US">United States (General)</option>
                            <option value="UK">United Kingdom</option>
                            <option value="EU">European Union</option>
                            <option value="US_CA">California (US)</option>
                            <option value="IN">India</option>
                        </select>
                        <p className="text-xs text-gray-500 mt-1">
                            This allows the agent to cite relevant consumer protection frameworks if you choose to escalate.
                        </p>
                    </div>

                    <div className="bg-blue-50 p-4 rounded-md border border-blue-100 mb-4">
                        <label className="flex items-start gap-3 cursor-pointer">
                            <input
                                type="checkbox"
                                defaultChecked={true}
                                {...register("isAutonomous")}
                                className="mt-1 w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                            />
                            <div>
                                <span className="block text-sm font-semibold text-blue-900">Autopilot Mode (Recommended)</span>
                                <span className="block text-xs text-blue-700 mt-1">
                                    The agent will automatically reply to routine messages.
                                    Risky actions (escalations, settlements) will ALWAYS pause for your approval.
                                </span>
                            </div>
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg shadow-lg hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 font-bold text-lg transition-all"
                    >
                        {loading ? "Starting..." : "Start Dispute — We'll handle it"}
                    </button>
                </form>
            </div>
        </div>
    )
}
