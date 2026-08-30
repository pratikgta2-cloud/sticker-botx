const BASE_URL = "https://api.telegram.org";

export class TelegramApi {
  private token: string;

  constructor(botToken: string) {
    this.token = botToken;
  }

  private async call(method: string, params: Record<string, any> = {}): Promise<any> {
    const url = `${BASE_URL}/bot${this.token}/${method}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(`Telegram API error: ${data.description}`);
    return data.result;
  }

  async getFileLink(fileId: string): Promise<string> {
    const file = await this.call("getFile", { file_id: fileId });
    return `${BASE_URL}/file/bot${this.token}/${file.file_path}`;
  }

  async getChat(chatId: number | string): Promise<any> {
    return this.call("getChat", { chat_id: chatId });
  }

  async callApi(method: string, params: Record<string, any> = {}): Promise<any> {
    return this.call(method, params);
  }
}
