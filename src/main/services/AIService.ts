import { ClaudeCliService } from './ClaudeCliService.js'

// งาน AI ทั้งหมดเรียก `claude` CLI ที่ login ไว้แล้ว ไม่ใช้ API key
export class AIService {
  private cli = new ClaudeCliService()

  async ask(prompt: string, systemPrompt?: string): Promise<string> {
    return (await this.cli.stream(prompt, () => {}, { systemPrompt, oneShot: true })).text
  }

  async stream(prompt: string, onChunk: (text: string) => void, systemPrompt?: string): Promise<void> {
    await this.cli.stream(prompt, onChunk, { systemPrompt, oneShot: true })
  }

  /** แชตใน AI Terminal: คืน session id ไว้คุยต่อ */
  async chat(prompt: string, onChunk: (text: string) => void, resume?: string, imagePath?: string): Promise<string | undefined> {
    return (await this.cli.stream(prompt, onChunk, { systemPrompt: CHAT_SYSTEM, resume, imagePath })).sessionId
  }
}

const CHAT_SYSTEM =
  'คุณเป็นผู้ช่วย QA ในแอป QADash ตอบเป็นภาษาไทย สั้นและตรง ' +
  'คุณไม่มีเครื่องมือแก้แผนงาน ไฟล์ หรือ Jira ถ้าผู้ใช้บอกว่าทำอะไรเสร็จแล้ว ให้บอกว่าต้องติ๊กในแอปหรือเปลี่ยนสถานะใน Jira เอง แล้วกด "อัปเดตสถานะงาน" ' +
  'ห้ามบอกว่าบันทึกหรือแก้ให้แล้ว'
