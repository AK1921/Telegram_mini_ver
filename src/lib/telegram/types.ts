export interface TelegramBotInfo {
  id: number;
  is_bot: boolean;
  first_name: string;
  username: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
}

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface SendTelegramMessageOptions {
  chatId: string;
  text?: string;
  parseMode?: "HTML" | "MarkdownV2" | "Markdown";
  buttons?: InlineKeyboardButton[][];
  documentUrl?: string;
  documentBuffer?: Buffer;
  fileName?: string;
  mimeType?: string;
  photoUrl?: string;
  photoBuffer?: Buffer;
  audioBuffer?: Buffer;
  videoBuffer?: Buffer;
  mediaKind?: "DOCUMENT" | "IMAGE" | "AUDIO" | "VIDEO";
  caption?: string;
  replyToMessageId?: string;
}

export interface SendTelegramResult {
  success: boolean;
  telegramMessageId?: string;
  status: "SENT" | "DELIVERED" | "FAILED";
  errorCode?: string;
  errorReason?: string;
  rawResponse?: any;
}

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: {
      id: number;
      is_bot: boolean;
      first_name: string;
      last_name?: string;
      username?: string;
    };
    chat: {
      id: number;
      type: "private" | "group" | "supergroup" | "channel";
      title?: string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
    date: number;
    text?: string;
    caption?: string;
    document?: {
      file_id: string;
      file_unique_id: string;
      file_name?: string;
      mime_type?: string;
      file_size?: number;
    };
    photo?: Array<{
      file_id: string;
      file_unique_id: string;
      width: number;
      height: number;
    }>;
    contact?: {
      phone_number: string;
      first_name: string;
      last_name?: string;
      user_id?: number;
    };
  };
  callback_query?: {
    id: string;
    from: {
      id: number;
      is_bot: boolean;
      first_name: string;
      last_name?: string;
      username?: string;
    };
    message?: {
      message_id: number;
      chat: {
        id: number;
        type: string;
      };
      text?: string;
    };
    data?: string;
  };
}

export interface ITelegramProvider {
  isLive: boolean;
  getMe(): Promise<{ success: boolean; bot?: TelegramBotInfo; error?: string }>;
  sendMessage(options: SendTelegramMessageOptions): Promise<SendTelegramResult>;
  sendDocument(options: SendTelegramMessageOptions): Promise<SendTelegramResult>;
  sendPhoto(options: SendTelegramMessageOptions): Promise<SendTelegramResult>;
  sendAudio(options: SendTelegramMessageOptions): Promise<SendTelegramResult>;
  sendVideo(options: SendTelegramMessageOptions): Promise<SendTelegramResult>;
  deleteMessage(chatId: string, messageId: string): Promise<{ success: boolean; error?: string }>;
  editMessageText(chatId: string, messageId: string, text: string): Promise<{ success: boolean; error?: string }>;
  setMessageReaction(chatId: string, messageId: string, emoji: string): Promise<{ success: boolean; error?: string }>;
  forwardMessage(toChatId: string, fromChatId: string, messageId: string): Promise<SendTelegramResult>;
  setWebhook(url: string, secretToken?: string): Promise<{ success: boolean; description?: string; error?: string }>;
  deleteWebhook(): Promise<{ success: boolean; error?: string }>;
  getWebhookInfo(): Promise<{ success: boolean; info?: any; error?: string }>;
  getUpdates(offset?: number, limit?: number): Promise<{ success: boolean; updates: TelegramUpdate[]; error?: string }>;
  answerCallbackQuery(callbackQueryId: string, text?: string): Promise<boolean>;
  setMyCommands(commands: Array<{ command: string; description: string }>): Promise<boolean>;
}

