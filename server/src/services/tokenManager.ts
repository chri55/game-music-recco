export class TokenManager {
  private token: string | null = null
  private expiresAt = 0

  constructor(
    private fetchFn: () => Promise<{ token: string; expiresIn: number }>
  ) {}

  async getToken(): Promise<string> {
    if (this.token && Date.now() < this.expiresAt - 60_000) return this.token
    const { token, expiresIn } = await this.fetchFn()
    this.token = token
    this.expiresAt = Date.now() + expiresIn * 1000
    return this.token
  }
}
