import {
  ITelegramProvider,
  SendTelegramMessageOptions,
  SendTelegramResult,
  TelegramBotInfo,
  TelegramUpdate,
} from "./types";

const TELEGRAM_API_BASE = "https://api.telegram.org";

/**
 * Official Telegram Bot HTTP API provider.
 * Supports text, documents, photos, audio/songs, videos, reactions, forwarding, and deletion.
 */
export class TelegramProvider implements ITelegramProvider {
  public readonly isLive = true;
  private readonly token: string;

  constructor(botToken: string) {
    this.token = botToken.trim();
  }

  private url(method: string): string {
    return `${TELEGRAM_API_BASE}/bot${this.token}/${method}`;
  }

  private async postJson<T = any>(
    method: string,
    payload: Record<string, any>
  ): Promise<{ ok: boolean; result?: T; error_code?: number; description?: string }> {
    const res = await fetch(this.url(method), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  private async postMultipart(
    method: string,
    field: "document" | "photo" | "audio" | "video",
    buffer: Buffer,
    options: SendTelegramMessageOptions
  ): Promise<SendTelegramResult> {
    try {
      const form = new FormData();
      form.append("chat_id", options.chatId);
      const blob = new Blob([new Uint8Array(buffer)], {
        type: options.mimeType || "application/octet-stream",
      });
      form.append(field, blob, options.fileName || `${field}.bin`);
      if (options.caption || options.text) {
        form.append("caption", options.caption || options.text || "");
      }
      if (options.parseMode) form.append("parse_mode", options.parseMode);
      if (options.buttons && options.buttons.length > 0) {
        form.append("reply_markup", JSON.stringify({ inline_keyboard: options.buttons }));
      }

      const res = await fetch(this.url(method), { method: "POST", body: form });
      const data = await res.json();
      if (!data.ok) {
        return {
          success: false,
          status: "FAILED",
          errorCode: String(data.error_code || "TELEGRAM_MEDIA_ERROR"),
          errorReason: data.description || `Failed to send ${field}`,
          rawResponse: data,
        };
      }
      return {
        success: true,
        status: "DELIVERED",
        telegramMessageId: String(data.result?.message_id),
        rawResponse: data.result,
      };
    } catch (err: any) {
      return {
        success: false,
        status: "FAILED",
        errorCode: "NETWORK_ERROR",
        errorReason: err.message || `Failed to upload ${field} to Telegram`,
      };
    }
  }

  async getMe(): Promise<{ success: boolean; bot?: TelegramBotInfo; error?: string }> {
    try {
      const res = await fetch(this.url("getMe"));
      const data = await res.json();
      if (!data.ok) {
        return { success: false, error: data.description || "Telegram getMe failed" };
      }
      return { success: true, bot: data.result };
    } catch (err: any) {
      return { success: false, error: err.message || "Network error calling Telegram getMe" };
    }
  }

  async sendMessage(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    if (options.mediaKind === "AUDIO" || options.audioBuffer) return this.sendAudio(options);
    if (options.mediaKind === "VIDEO" || options.videoBuffer) return this.sendVideo(options);
    if (options.mediaKind === "IMAGE" || options.photoBuffer || options.photoUrl) return this.sendPhoto(options);
    if (options.mediaKind === "DOCUMENT" || options.documentBuffer || options.documentUrl) return this.sendDocument(options);

    try {
      const payload: Record<string, any> = {
        chat_id: options.chatId,
        text: options.text || "",
      };
      if (options.parseMode) payload.parse_mode = options.parseMode;
      if (options.replyToMessageId) {
        payload.reply_parameters = { message_id: Number(options.replyToMessageId) };
      }
      if (options.buttons && options.buttons.length > 0) {
        payload.reply_markup = { inline_keyboard: options.buttons };
      }

      const data = await this.postJson("sendMessage", payload);
      if (!data.ok) {
        return {
          success: false,
          status: "FAILED",
          errorCode: String(data.error_code || "TELEGRAM_ERROR"),
          errorReason: data.description || "Failed to send Telegram message",
          rawResponse: data,
        };
      }

      return {
        success: true,
        status: "DELIVERED",
        telegramMessageId: String(data.result?.message_id),
        rawResponse: data.result,
      };
    } catch (err: any) {
      return {
        success: false,
        status: "FAILED",
        errorCode: "NETWORK_ERROR",
        errorReason: err.message || "Telegram API request failed",
      };
    }
  }

  async sendDocument(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    if (options.documentBuffer) {
      return this.postMultipart("sendDocument", "document", options.documentBuffer, options);
    }
    try {
      const payload: Record<string, any> = {
        chat_id: options.chatId,
        document: options.documentUrl,
      };
      if (options.caption || options.text) payload.caption = options.caption || options.text;
      if (options.parseMode) payload.parse_mode = options.parseMode;
      if (options.buttons && options.buttons.length > 0) {
        payload.reply_markup = { inline_keyboard: options.buttons };
      }
      const data = await this.postJson("sendDocument", payload);
      if (!data.ok) {
        return {
          success: false,
          status: "FAILED",
          errorCode: String(data.error_code || "TELEGRAM_DOC_ERROR"),
          errorReason: data.description || "Failed to send Telegram document",
          rawResponse: data,
        };
      }
      return {
        success: true,
        status: "DELIVERED",
        telegramMessageId: String(data.result?.message_id),
        rawResponse: data.result,
      };
    } catch (err: any) {
      return {
        success: false,
        status: "FAILED",
        errorCode: "NETWORK_ERROR",
        errorReason: err.message || "Failed to send document to Telegram",
      };
    }
  }

  async sendPhoto(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    const buf = options.photoBuffer || options.documentBuffer;
    if (buf) {
      return this.postMultipart("sendPhoto", "photo", buf, options);
    }
    try {
      const payload: Record<string, any> = {
        chat_id: options.chatId,
        photo: options.photoUrl,
      };
      if (options.caption || options.text) payload.caption = options.caption || options.text;
      if (options.parseMode) payload.parse_mode = options.parseMode;
      if (options.buttons && options.buttons.length > 0) {
        payload.reply_markup = { inline_keyboard: options.buttons };
      }

      const data = await this.postJson("sendPhoto", payload);
      if (!data.ok) {
        return {
          success: false,
          status: "FAILED",
          errorCode: String(data.error_code || "TELEGRAM_PHOTO_ERROR"),
          errorReason: data.description || "Failed to send Telegram photo",
          rawResponse: data,
        };
      }

      return {
        success: true,
        status: "DELIVERED",
        telegramMessageId: String(data.result?.message_id),
        rawResponse: data.result,
      };
    } catch (err: any) {
      return {
        success: false,
        status: "FAILED",
        errorCode: "NETWORK_ERROR",
        errorReason: err.message || "Failed to send photo to Telegram",
      };
    }
  }

  async sendAudio(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    const buf = options.audioBuffer || options.documentBuffer;
    if (!buf) {
      return { success: false, status: "FAILED", errorReason: "Audio buffer is required" };
    }
    return this.postMultipart("sendAudio", "audio", buf, options);
  }

  async sendVideo(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    const buf = options.videoBuffer || options.documentBuffer;
    if (!buf) {
      return { success: false, status: "FAILED", errorReason: "Video buffer is required" };
    }
    return this.postMultipart("sendVideo", "video", buf, options);
  }

  async deleteMessage(chatId: string, messageId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.postJson("deleteMessage", {
        chat_id: chatId,
        message_id: Number(messageId),
      });
      return { success: Boolean(data.ok), error: data.description };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async editMessageText(chatId: string, messageId: string, text: string): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.postJson("editMessageText", {
        chat_id: chatId,
        message_id: Number(messageId),
        text,
      });
      return { success: Boolean(data.ok), error: data.description };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async setMessageReaction(
    chatId: string,
    messageId: string,
    emoji: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.postJson("setMessageReaction", {
        chat_id: chatId,
        message_id: Number(messageId),
        reaction: emoji ? [{ type: "emoji", emoji }] : [],
      });
      return { success: Boolean(data.ok), error: data.description };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async forwardMessage(toChatId: string, fromChatId: string, messageId: string): Promise<SendTelegramResult> {
    try {
      const data = await this.postJson("forwardMessage", {
        chat_id: toChatId,
        from_chat_id: fromChatId,
        message_id: Number(messageId),
      });
      if (!data.ok) {
        return {
          success: false,
          status: "FAILED",
          errorCode: String(data.error_code || "FORWARD_ERROR"),
          errorReason: data.description || "Failed to forward message",
        };
      }
      return {
        success: true,
        status: "DELIVERED",
        telegramMessageId: String(data.result?.message_id),
      };
    } catch (err: any) {
      return { success: false, status: "FAILED", errorReason: err.message };
    }
  }

  async setWebhook(
    url: string,
    secretToken?: string
  ): Promise<{ success: boolean; description?: string; error?: string }> {
    try {
      const payload: Record<string, any> = {
        url,
        allowed_updates: ["message", "callback_query"],
      };
      if (secretToken) payload.secret_token = secretToken;
      const data = await this.postJson("setWebhook", payload);
      if (!data.ok) {
        return { success: false, error: data.description || "Failed to set webhook" };
      }
      return { success: true, description: data.description || "Webhook registered" };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async deleteWebhook(): Promise<{ success: boolean; error?: string }> {
    try {
      const data = await this.postJson("deleteWebhook", { drop_pending_updates: false });
      return { success: Boolean(data.ok), error: data.description };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async getWebhookInfo(): Promise<{ success: boolean; info?: any; error?: string }> {
    try {
      const res = await fetch(this.url("getWebhookInfo"));
      const data = await res.json();
      if (!data.ok) return { success: false, error: data.description };
      return { success: true, info: data.result };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async getUpdates(
    offset = 0,
    limit = 50
  ): Promise<{ success: boolean; updates: TelegramUpdate[]; error?: string }> {
    try {
      const data = await this.postJson<TelegramUpdate[]>("getUpdates", {
        offset,
        limit,
        timeout: 0,
        allowed_updates: ["message", "callback_query"],
      });
      if (!data.ok) {
        return { success: false, updates: [], error: data.description };
      }
      return { success: true, updates: data.result || [] };
    } catch (err: any) {
      return { success: false, updates: [], error: err.message };
    }
  }

  async answerCallbackQuery(callbackQueryId: string, text?: string): Promise<boolean> {
    try {
      const data = await this.postJson("answerCallbackQuery", {
        callback_query_id: callbackQueryId,
        text,
      });
      return Boolean(data.ok);
    } catch {
      return false;
    }
  }

  async setMyCommands(commands: Array<{ command: string; description: string }>): Promise<boolean> {
    try {
      const data = await this.postJson("setMyCommands", { commands });
      return Boolean(data.ok);
    } catch {
      return false;
    }
  }
}

/**
 * Simulated Telegram provider for local development & testing without a live bot token.
 */
export class MockTelegramProvider implements ITelegramProvider {
  public readonly isLive = false;

  async getMe(): Promise<{ success: boolean; bot?: TelegramBotInfo }> {
    return {
      success: true,
      bot: {
        id: 7000123456,
        is_bot: true,
        first_name: "Portal Demo Bot (Mock)",
        username: "portal_demo_mock_bot",
        can_join_groups: true,
        can_read_all_group_messages: false,
        supports_inline_queries: false,
      },
    };
  }

  async sendMessage(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    console.log(`[MOCK TELEGRAM] -> chat_id=${options.chatId} | text="${(options.text || options.caption || "").slice(0, 80)}"`);
    return {
      success: true,
      status: "DELIVERED",
      telegramMessageId: `mock_tg_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    };
  }

  async sendDocument(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    console.log(`[MOCK TELEGRAM DOC] -> chat_id=${options.chatId} | file="${options.fileName || options.documentUrl || "document.pdf"}"`);
    return {
      success: true,
      status: "DELIVERED",
      telegramMessageId: `mock_tg_doc_${Date.now()}`,
    };
  }

  async sendPhoto(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    console.log(`[MOCK TELEGRAM PHOTO] -> chat_id=${options.chatId} | file="${options.fileName || options.photoUrl || "photo.jpg"}"`);
    return {
      success: true,
      status: "DELIVERED",
      telegramMessageId: `mock_tg_photo_${Date.now()}`,
    };
  }

  async sendAudio(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    console.log(`[MOCK TELEGRAM AUDIO] -> chat_id=${options.chatId} | file="${options.fileName || "audio.mp3"}"`);
    return {
      success: true,
      status: "DELIVERED",
      telegramMessageId: `mock_tg_audio_${Date.now()}`,
    };
  }

  async sendVideo(options: SendTelegramMessageOptions): Promise<SendTelegramResult> {
    console.log(`[MOCK TELEGRAM VIDEO] -> chat_id=${options.chatId} | file="${options.fileName || "video.mp4"}"`);
    return {
      success: true,
      status: "DELIVERED",
      telegramMessageId: `mock_tg_video_${Date.now()}`,
    };
  }

  async deleteMessage(): Promise<{ success: boolean }> {
    return { success: true };
  }

  async editMessageText(): Promise<{ success: boolean }> {
    return { success: true };
  }

  async setMessageReaction(): Promise<{ success: boolean }> {
    return { success: true };
  }

  async forwardMessage(): Promise<SendTelegramResult> {
    return {
      success: true,
      status: "DELIVERED",
      telegramMessageId: `mock_tg_fwd_${Date.now()}`,
    };
  }

  async setWebhook(url: string): Promise<{ success: boolean; description?: string }> {
    return { success: true, description: `Mock webhook registered for ${url}` };
  }

  async deleteWebhook(): Promise<{ success: boolean }> {
    return { success: true };
  }

  async getWebhookInfo(): Promise<{ success: boolean; info?: any }> {
    return {
      success: true,
      info: { url: "", has_custom_certificate: false, pending_update_count: 0, mock: true },
    };
  }

  async getUpdates(): Promise<{ success: boolean; updates: TelegramUpdate[] }> {
    return { success: true, updates: [] };
  }

  async answerCallbackQuery(): Promise<boolean> {
    return true;
  }

  async setMyCommands(): Promise<boolean> {
    return true;
  }
}
