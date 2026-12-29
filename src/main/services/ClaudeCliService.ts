import { spawn } from 'child_process'
import { homedir, tmpdir } from 'os'
import { dirname } from 'path'
import { AI_MODEL } from '../../shared/constants.js'

const STREAM_TIMEOUT_MS = 180_000

export interface StreamOptions {
  systemPrompt?: string
  imagePath?: string
  resume?: string // session id ของรอบก่อน
  oneShot?: boolean // ไม่เก็บ session ลงเครื่อง
}
interface CliMessage {
  type: string
  session_id?: string
  is_error?: boolean
  result?: string
  event?: { delta?: { type?: string; text?: string } }
}

// เรียก `claude` CLI แบบ headless (-p) เพื่อเรียบเรียงข้อความ — ใช้ auth ที่ผู้ใช้ล็อกอินไว้แล้ว
// ไม่ต้องใส่ API key (ตรงกับดีไซน์ของแอปที่ Settings ระบุว่า "เรียก claude CLI โดยตรง")
export class ClaudeCliService {
  // เติม path ที่ claude มักถูกติดตั้ง เผื่อ PATH ของ Electron ไม่ครบ
  private readonly env = {
    ...process.env,
    PATH: [
      `${homedir()}/.local/bin`,
      '/opt/homebrew/bin',
      '/usr/local/bin',
      process.env.PATH ?? '',
    ].join(':'),
  }

  /** ส่ง prompt เข้า stdin, คืน stdout เป็น text — reject ถ้า claude ไม่มี/exit ไม่ใช่ 0/timeout */
  async run(prompt: string, timeoutMs = 90_000): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn('claude', ['-p'], { env: this.env })
      let out = ''
      let err = ''
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        reject(new Error('claude CLI timeout'))
      }, timeoutMs)

      child.stdout.on('data', (d) => (out += d.toString()))
      child.stderr.on('data', (d) => (err += d.toString()))
      child.on('error', (e) => {
        clearTimeout(timer)
        reject(e)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve(out.trim())
        else reject(new Error(err.trim() || `claude CLI exited ${code}`))
      })

      child.stdin.write(prompt)
      child.stdin.end()
    })
  }

  /**
   * แบบทยอยตอบ สำหรับ AI Terminal และงาน AI อื่น
   * ปิดเครื่องมือและ MCP ทั้งหมด แชตจึงแก้ไฟล์หรือ Jira ไม่ได้ · มีรูปแนบถึงเปิด Read เฉพาะโฟลเดอร์ของรูป
   * @returns ข้อความเต็ม และ session id ไว้คุยต่อ
   */
  stream(prompt: string, onChunk: (text: string) => void, opts: StreamOptions = {}): Promise<{ text: string; sessionId?: string }> {
    const args = [
      '-p', '--output-format', 'stream-json', '--include-partial-messages', '--verbose',
      '--model', AI_MODEL,
      '--strict-mcp-config', '--disable-slash-commands', '--permission-mode', 'dontAsk',
      '--tools', opts.imagePath ? 'Read' : '',
    ]
    if (opts.imagePath) args.push('--add-dir', dirname(opts.imagePath))
    if (opts.systemPrompt) args.push('--system-prompt', opts.systemPrompt)
    if (opts.resume) args.push('--resume', opts.resume)
    if (opts.oneShot) args.push('--no-session-persistence')

    return new Promise((resolve, reject) => {
      const child = spawn('claude', args, { env: this.env, cwd: tmpdir() })
      let buffer = ''
      let err = ''
      let text = ''
      let sessionId: string | undefined
      let failure = ''
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        reject(new Error('claude ตอบไม่ทันใน 3 นาที'))
      }, STREAM_TIMEOUT_MS)

      const handle = (line: string) => {
        if (!line.trim()) return
        let msg: CliMessage
        try {
          msg = JSON.parse(line) as CliMessage
        } catch {
          return
        }
        sessionId = msg.session_id ?? sessionId
        if (msg.type === 'stream_event' && msg.event?.delta?.type === 'text_delta') {
          text += msg.event.delta.text ?? ''
          onChunk(msg.event.delta.text ?? '')
        }
        if (msg.type === 'result' && msg.is_error) failure = msg.result || 'claude ตอบไม่สำเร็จ'
      }

      child.stdout.setEncoding('utf8') // ภาษาไทยไม่ขาดกลางตัวอักษร
      child.stdout.on('data', (d: string) => {
        const lines = (buffer + d).split('\n')
        buffer = lines.pop() ?? ''
        lines.forEach(handle)
      })
      child.stderr.on('data', (d) => (err += d.toString()))
      child.on('error', (e: NodeJS.ErrnoException) => {
        clearTimeout(timer)
        reject(e.code === 'ENOENT' ? new Error('ไม่พบคำสั่ง claude ในเครื่อง ติดตั้ง Claude Code และ login ก่อน') : e)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        handle(buffer)
        if (code === 0 && !failure) resolve({ text: text.trim(), sessionId })
        else reject(new Error(failure || err.trim() || `claude CLI exited ${code}`))
      })

      child.stdin.write(prompt)
      child.stdin.end()
    })
  }
}
