// Mastodon API response types for The Forkiverse
// These mirror the Mastodon REST API v1 response shapes.
// Ref: https://docs.joinmastodon.org/entities/

export interface MastodonAccount {
  id: string;
  username: string;
  acct: string; // "user" for local, "user@instance" for remote
  display_name: string;
  note: string; // HTML bio
  url: string;
  uri: string;
  avatar: string;
  avatar_static: string;
  header: string;
  header_static: string;
  locked: boolean;
  bot: boolean;
  created_at: string;
  followers_count: number;
  following_count: number;
  statuses_count: number;
  last_status_at: string | null;
  emojis: MastodonEmoji[];
  fields: MastodonField[];
}

export interface MastodonField {
  name: string;
  value: string; // HTML
  verified_at: string | null;
}

export interface MastodonEmoji {
  shortcode: string;
  url: string;
  static_url: string;
  visible_in_picker: boolean;
}

export interface MastodonStatus {
  id: string;
  uri: string;
  url: string | null;
  created_at: string;
  account: MastodonAccount;
  content: string; // HTML
  visibility: 'public' | 'unlisted' | 'private' | 'direct';
  sensitive: boolean;
  spoiler_text: string;
  media_attachments: MastodonMediaAttachment[];
  application?: MastodonApplication | null;
  mentions: MastodonMention[];
  tags: MastodonTag[];
  emojis: MastodonEmoji[];
  reblogs_count: number;
  favourites_count: number;
  replies_count: number;
  in_reply_to_id: string | null;
  in_reply_to_account_id: string | null;
  reblog: MastodonStatus | null;
  card: MastodonCard | null;
  poll: MastodonPoll | null;
  language: string | null;
  text?: string | null; // Plain text (only for own statuses)
  edited_at?: string | null;
  favourited?: boolean | null;
  reblogged?: boolean | null;
  muted?: boolean | null;
  bookmarked?: boolean | null;
  pinned?: boolean | null;
  // Mastodon 4.x quote support
  quote_id?: string | null;
  quote?: MastodonStatus | null;
}

export interface MastodonMediaAttachment {
  id: string;
  type: 'image' | 'video' | 'gifv' | 'audio' | 'unknown';
  url: string;
  preview_url: string | null;
  remote_url: string | null;
  description: string | null;
  blurhash: string | null;
  meta: MastodonMediaMeta | null;
}

export interface MastodonMediaMeta {
  original?: {
    width?: number;
    height?: number;
    aspect?: number;
    duration?: number;
    frame_rate?: string;
  };
  small?: {
    width?: number;
    height?: number;
    aspect?: number;
  };
}

export interface MastodonCard {
  url: string;
  title: string;
  description: string;
  type: 'link' | 'photo' | 'video' | 'rich';
  image: string | null;
  author_name: string;
  author_url: string;
  provider_name: string;
  provider_url: string;
  width: number;
  height: number;
  blurhash: string | null;
}

export interface MastodonMention {
  id: string;
  username: string;
  acct: string;
  url: string;
}

export interface MastodonTag {
  name: string;
  url: string;
}

export interface MastodonPoll {
  id: string;
  expires_at: string | null;
  expired: boolean;
  multiple: boolean;
  votes_count: number;
  voters_count: number | null;
  options: MastodonPollOption[];
  emojis: MastodonEmoji[];
  voted: boolean | null;
  own_votes: number[] | null;
}

export interface MastodonPollOption {
  title: string;
  votes_count: number | null;
}

export interface MastodonNotification {
  id: string;
  type: 'mention' | 'status' | 'reblog' | 'follow' | 'follow_request' | 'favourite' | 'poll' | 'update' | 'admin.sign_up' | 'admin.report';
  created_at: string;
  account: MastodonAccount;
  status: MastodonStatus | null;
}

export interface MastodonContext {
  ancestors: MastodonStatus[];
  descendants: MastodonStatus[];
}

export interface MastodonApplication {
  name: string;
  website: string | null;
  client_id?: string;
  client_secret?: string;
}

export interface MastodonToken {
  access_token: string;
  token_type: string;
  scope: string;
  created_at: number;
}

export interface MastodonRelationship {
  id: string;
  following: boolean;
  followed_by: boolean;
  blocking: boolean;
  muting: boolean;
  requested: boolean;
  endorsed: boolean;
  note: string;
}
