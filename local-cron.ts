
const POLLING_INTERVAL_MS = 60 * 1000 // 1 minute
const ENDPOINT = "http://localhost:3000/api/cron/poll-gmail"

console.log(`[Local Cron] Starting poller...`)
console.log(`[Local Cron] Target: ${ENDPOINT}`)
console.log(`[Local Cron] Interval: ${POLLING_INTERVAL_MS / 1000}s`)

async function poll() {
    try {
        console.log(`[Local Cron] Pinging at ${new Date().toISOString()}...`)
        const res = await fetch(ENDPOINT)
        if (res.ok) {
            console.log(`[Local Cron] Success: ${res.status}`)
        } else {
            console.error(`[Local Cron] Failed: ${res.status} ${res.statusText}`)
        }
    } catch (e) {
        console.error(`[Local Cron] Error:`, e)
    }
}

// Initial run
poll()

// Loop
setInterval(poll, POLLING_INTERVAL_MS)
