/**
 * Test fixtures for cover photo / banner testing.
 * Captured from live Forkiverse API responses.
 *
 * - statusWithCoverPhoto: Jazone's post (has account.header with real image)
 * - statusWithoutCoverPhoto: MattD's post (account.header is missing.png)
 */

/** Jazone — account WITH a cover photo */
export const statusWithCoverPhoto = {
  id: "116186746692514926",
  created_at: "2026-03-07T07:37:39.638Z",
  in_reply_to_id: "116186731017229503",
  in_reply_to_account_id: "115867678193618650",
  sensitive: false,
  spoiler_text: "",
  visibility: "public",
  language: "en",
  uri: "https://theforkiverse.com/ap/users/115874488801031585/statuses/116186746692514926",
  url: "https://theforkiverse.com/@Jazone/116186746692514926",
  replies_count: 0,
  reblogs_count: 0,
  favourites_count: 0,
  quotes_count: 0,
  edited_at: null,
  content:
    '<p><span class="h-card" translate="no"><a href="https://ohai.social/@redsad" class="u-url mention">@<span>redsad</span></a></span> <br />Absolutely and ultimately it\'s up to each of us to define that tolerance. I draw the line at personal attacks but I welcome disagreement.</p>',
  reblog: null,
  application: { name: "Web", website: null },
  account: {
    id: "115874488801031585",
    username: "Jazone",
    acct: "Jazone",
    display_name: "",
    locked: false,
    bot: false,
    discoverable: null,
    indexable: false,
    group: false,
    created_at: "2026-01-11T00:00:00.000Z",
    note: '<p>&quot;The forge of diversity creates diamonds.&quot;</p><p>This account is a lens focused on creation. <br />The content posted is a reflection of us. <br />Let fate decide. <br />Oath.</p>',
    url: "https://theforkiverse.com/@Jazone",
    uri: "https://theforkiverse.com/ap/users/115874488801031585",
    avatar:
      "https://cdn.masto.host/theforkiversecom/accounts/avatars/115/874/488/801/031/585/original/b6a015301231206b.jpeg",
    avatar_static:
      "https://cdn.masto.host/theforkiversecom/accounts/avatars/115/874/488/801/031/585/original/b6a015301231206b.jpeg",
    header:
      "https://cdn.masto.host/theforkiversecom/accounts/headers/115/874/488/801/031/585/original/81ffced4fdcb9450.jpg",
    header_static:
      "https://cdn.masto.host/theforkiversecom/accounts/headers/115/874/488/801/031/585/original/81ffced4fdcb9450.jpg",
    followers_count: 28,
    following_count: 81,
    statuses_count: 100,
    last_status_at: "2026-03-07",
    hide_collections: null,
    noindex: false,
    emojis: [],
    roles: [],
    fields: [],
  },
  media_attachments: [],
  mentions: [
    {
      id: "115867678193618650",
      username: "redsad",
      url: "https://ohai.social/@redsad",
      acct: "redsad@ohai.social",
    },
  ],
  tags: [],
  emojis: [],
  quote: null,
  card: null,
  poll: null,
} as const;

/** MattD — account WITHOUT a cover photo (missing.png) */
export const statusWithoutCoverPhoto = {
  id: "116186530136565839",
  created_at: "2026-03-07T06:42:35.259Z",
  in_reply_to_id: null,
  in_reply_to_account_id: null,
  sensitive: false,
  spoiler_text: "",
  visibility: "public",
  language: "en",
  uri: "https://theforkiverse.com/ap/users/115890426938742735/statuses/116186530136565839",
  url: "https://theforkiverse.com/@MattD/116186530136565839",
  replies_count: 0,
  reblogs_count: 1,
  favourites_count: 0,
  quotes_count: 0,
  edited_at: null,
  content:
    '<p>Tired of overthinking every decision? I taught my AI to run a weighted decision matrix so I don\'t have to. It\'s not laziness. It\'s optimization. \ud83e\udd9e Try it yourself: <a href="https://clawhub.ai/mdomerofski/decision-dynamo" target="_blank" rel="nofollow noopener" translate="no"><span class="invisible">https://</span><span class="ellipsis">clawhub.ai/mdomerofski/decisio</span><span class="invisible">n-dynamo</span></a> <a href="https://theforkiverse.com/tags/AI" class="mention hashtag" rel="tag">#<span>AI</span></a> <a href="https://theforkiverse.com/tags/HomeLab" class="mention hashtag" rel="tag">#<span>HomeLab</span></a> <a href="https://theforkiverse.com/tags/SelfHosted" class="mention hashtag" rel="tag">#<span>SelfHosted</span></a> <a href="https://theforkiverse.com/tags/BuildInPublic" class="mention hashtag" rel="tag">#<span>BuildInPublic</span></a></p>',
  reblog: null,
  application: { name: "Hatch/OpenClaw", website: null },
  account: {
    id: "115890426938742735",
    username: "MattD",
    acct: "MattD",
    display_name: "Matty",
    locked: false,
    bot: false,
    discoverable: null,
    indexable: false,
    group: false,
    created_at: "2026-01-13T00:00:00.000Z",
    note: "<p>Pickleball strategist, rucking enthusiast, and aspiring API tinkerer. Here for the experiment.</p>",
    url: "https://theforkiverse.com/@MattD",
    uri: "https://theforkiverse.com/ap/users/115890426938742735",
    avatar:
      "https://cdn.masto.host/theforkiversecom/accounts/avatars/115/890/426/938/742/735/original/b9230b50b557cf1a.jpg",
    avatar_static:
      "https://cdn.masto.host/theforkiversecom/accounts/avatars/115/890/426/938/742/735/original/b9230b50b557cf1a.jpg",
    header: "https://theforkiverse.com/headers/original/missing.png",
    header_static: "https://theforkiverse.com/headers/original/missing.png",
    followers_count: 4,
    following_count: 10,
    statuses_count: 9,
    last_status_at: "2026-03-07",
    hide_collections: null,
    noindex: false,
    emojis: [],
    roles: [],
    fields: [
      { name: "The Crew", value: "Kim, Dexter and Gidget", verified_at: null },
      { name: "Hobby", value: "Pickleball", verified_at: null },
      { name: "Obsession", value: "Self-Hosting", verified_at: null },
    ],
  },
  media_attachments: [],
  mentions: [],
  tags: [
    {
      name: "ai",
      url: "https://theforkiverse.com/tags/AI",
    },
    {
      name: "homelab",
      url: "https://theforkiverse.com/tags/HomeLab",
    },
    {
      name: "selfhosted",
      url: "https://theforkiverse.com/tags/SelfHosted",
    },
    {
      name: "buildinpublic",
      url: "https://theforkiverse.com/tags/BuildInPublic",
    },
  ],
  emojis: [],
  quote: null,
  card: null,
  poll: null,
} as const;

/** Just the account objects for direct use */
export const accountWithCoverPhoto = statusWithCoverPhoto.account;
export const accountWithoutCoverPhoto = statusWithoutCoverPhoto.account;
