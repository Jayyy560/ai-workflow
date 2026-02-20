"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

interface Evidence {
    id: string
    fileName: string
    fileUrl: string
    uploadedAt: string
}

export function EvidenceSection({ caseId }: { caseId: string }) {
    const [file, setFile] = useState<File | null>(null)
    const [uploading, setUploading] = useState(false)
    const [evidenceList, setEvidenceList] = useState<Evidence[]>([])
    const router = useRouter()

    useEffect(() => {
        fetchEvidence()
    }, [caseId])

    const fetchEvidence = async () => {
        const res = await fetch(`/api/cases/${caseId}/evidence`)
        if (res.ok) {
            const data = await res.json()
            setEvidenceList(data)
        }
    }

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!file) return

        setUploading(true)
        const formData = new FormData()
        formData.append("file", file)

        try {
            const res = await fetch(`/api/cases/${caseId}/evidence`, {
                method: "POST",
                body: formData,
            })

            if (!res.ok) throw new Error("Upload failed")

            await fetchEvidence()
            setFile(null)
            router.refresh()
        } catch (error) {
            console.error(error)
            alert("Failed to upload evidence")
        } finally {
            setUploading(false)
        }
    }

    return (
        <div className="bg-white rounded-lg shadow border p-6">
            <h3 className="text-lg font-semibold mb-4">Evidence</h3>

            <div className="space-y-4 mb-6">
                {evidenceList.length === 0 ? (
                    <p className="text-gray-500 text-sm italic">No evidence uploaded yet.</p>
                ) : (
                    <ul className="divide-y">
                        {evidenceList.map((item) => (
                            <li key={item.id} className="py-3 flex justify-between items-center">
                                <div>
                                    <p className="text-sm font-medium text-gray-900">{item.fileName}</p>
                                    <p className="text-xs text-gray-500">{new Date(item.uploadedAt).toISOString().replace('T', ' ').substring(0, 16)}</p>
                                </div>
                                <a
                                    href={item.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                                >
                                    View
                                </a>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <form onSubmit={handleUpload} className="flex gap-4 items-end">
                <div className="flex-1">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Upload File (PDF or Image)</label>
                    <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                </div>
                <button
                    type="submit"
                    disabled={!file || uploading}
                    className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {uploading ? "Uploading..." : "Upload"}
                </button>
            </form>
        </div>
    )
}
