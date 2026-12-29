import keytar from 'keytar'

type CredentialKey = 'jira-token' | 'anthropic-key'

export class KeychainService {
  private readonly SERVICE = 'QADash'
  // อ่าน Keychain ครั้งเดียวต่อการเปิดแอป ไม่งั้น macOS ถามรหัสทุกครั้งที่เรียก Jira
  // เก็บในหน่วยความจำของ main process เท่านั้น ไม่เขียนลงไฟล์
  private readonly cache = new Map<CredentialKey, Promise<string | null>>()

  async setCredential(key: CredentialKey, value: string): Promise<void> {
    this.cache.delete(key)
    try {
      await keytar.setPassword(this.SERVICE, key, value)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  getCredential(key: CredentialKey): Promise<string | null> {
    let pending = this.cache.get(key)
    if (!pending) {
      // เก็บ promise ไว้เลย คำขอที่มาพร้อมกันจะได้ถามรหัสครั้งเดียว
      pending = keytar.getPassword(this.SERVICE, key).then(
        (value) => {
          if (value === null) this.cache.delete(key)
          return value
        },
        (err: Error) => {
          this.cache.delete(key) // กด Deny แล้วลองใหม่ได้
          throw new Error('KEYCHAIN_ERROR: ' + err.message)
        }
      )
      this.cache.set(key, pending)
    }
    return pending
  }

  async deleteCredential(key: CredentialKey): Promise<void> {
    this.cache.delete(key)
    try {
      await keytar.deletePassword(this.SERVICE, key)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async setServicePassword(id: string, password: string): Promise<void> {
    try {
      await keytar.setPassword(this.SERVICE, `svc:${id}`, password)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async getServicePassword(id: string): Promise<string | null> {
    try {
      return await keytar.getPassword(this.SERVICE, `svc:${id}`)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async deleteServicePassword(id: string): Promise<void> {
    try {
      await keytar.deletePassword(this.SERVICE, `svc:${id}`)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async setServiceToken(id: string, token: string): Promise<void> {
    try {
      await keytar.setPassword(this.SERVICE, `svc:${id}:token`, token)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async getServiceToken(id: string): Promise<string | null> {
    try {
      return await keytar.getPassword(this.SERVICE, `svc:${id}:token`)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async deleteServiceToken(id: string): Promise<void> {
    try {
      await keytar.deletePassword(this.SERVICE, `svc:${id}:token`)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async setServiceSecret(id: string, secret: string): Promise<void> {
    try {
      await keytar.setPassword(this.SERVICE, `svc:${id}:secret`, secret)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async getServiceSecret(id: string): Promise<string | null> {
    try {
      return await keytar.getPassword(this.SERVICE, `svc:${id}:secret`)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }

  async deleteServiceSecret(id: string): Promise<void> {
    try {
      await keytar.deletePassword(this.SERVICE, `svc:${id}:secret`)
    } catch (err) {
      throw new Error('KEYCHAIN_ERROR: ' + (err as Error).message)
    }
  }
}
