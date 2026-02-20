import { writeFile, mkdir, unlink } from 'fs/promises'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { EvidenceType } from '@prisma/client'

export type StoredFile = {
    fileUrl: string
    fileType: EvidenceType
}

export async function saveFile(file: File): Promise<StoredFile> {
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Ensure upload directory exists
    const uploadDir = path.join(process.cwd(), 'public/uploads')
    await mkdir(uploadDir, { recursive: true })

    // Generate unique filename
    const uniqueName = `${Date.now()}-${uuidv4()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '')}`
    const filePath = path.join(uploadDir, uniqueName)

    // Save file
    await writeFile(filePath, buffer)

    // Determine type (simplified logic, but centralized)
    let fileType: EvidenceType = EvidenceType.OTHER
    if (file.type.startsWith("image/")) {
        fileType = EvidenceType.IMAGE
    } else if (file.type === "application/pdf") {
        fileType = EvidenceType.PDF
    }

    return {
        fileUrl: `/uploads/${uniqueName}`,
        fileType
    }
}

export async function deleteFile(fileUrl: string): Promise<void> {
    try {
        // Extract filename from URL (assumes local storage structure)
        const fileName = fileUrl.split('/uploads/')[1]
        if (!fileName) return

        const filePath = path.join(process.cwd(), 'public/uploads', fileName)
        await unlink(filePath)
    } catch (error) {
        console.error("Failed to delete file:", error)
        // Swallow error to prevent blocking main flows
    }
}
