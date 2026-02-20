import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'

export async function saveFile(file: File): Promise<string> {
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

    // Return relative public URL
    return `/uploads/${uniqueName}`
}
