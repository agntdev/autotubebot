# AutoYouTubeUploader — Bot specification

**Archetype:** workflow

**Voice:** professional and concise — write every user-facing message, button label, error, and empty state in this voice.

Automatically detects new media in a configured folder/URL, assembles images/audio into a video with generated title/thumbnail, and uploads to YouTube with optional manual approval via Telegram.

> This is the complete contract for the bot. Implement EVERY entry point, flow, feature, integration, and edge case below. The completeness review checks the bot against this document after each build pass.

## Primary audience

- content creators
- small business owners

## Success criteria

- Automated YouTube uploads with minimal user interaction
- Error notifications and retry capabilities in Telegram
- Configurable auto-upload vs manual approval mode

## Entry points

Every feature must be reachable from the bot's command/button surface (button-first; only /start and /help are slash commands).

- **/start** (command, actor: user, command: /start) — Open main menu with source status and pending uploads
- **Check New Media** (button, actor: user, callback: detection:manual_check) — Force immediate media scan of configured source
  - inputs: source_url
  - outputs: detected_media_packages
- **Edit Upload Settings** (button, actor: user, callback: settings:edit) — Configure auto-upload mode, source folder/URL, and title templates

## Flows

### Media Detection
_Trigger:_ source_polling

1. Poll configured source for new files
2. Group files into media packages by timestamp/filename
3. Generate video draft with auto-title/thumbnail

_Data touched:_ source_item, media_package, video_draft

### Preview & Approval
_Trigger:_ manual_approval_required

1. Send preview to owner's Telegram
2. Display approve/edit/retry options
3. Execute selected action

_Data touched:_ video_draft, upload_record

### YouTube Upload
_Trigger:_ approval_given || auto_mode_active

1. Render final video
2. Upload to YouTube with metadata
3. Post confirmation with video link

_Data touched:_ upload_record, video_draft

### Error Handling
_Trigger:_ upload_failed || render_failed

1. Send error notification
2. Offer retry button
3. Store failure state

_Data touched:_ upload_record

## Data entities

Durable data (must survive a restart) uses the toolkit's persistent store, never in-memory maps.

- **source_item** _(retention: persistent)_ — Folder/URL being monitored for new media
  - fields: url, last_checked_timestamp, polling_interval
- **media_package** _(retention: session)_ — Grouped images + audio file for video rendering
  - fields: file_list, grouping_timestamp, filename_order
- **video_draft** _(retention: persistent)_ — Generated video with metadata
  - fields: video_file, auto_title, thumbnail, description, tags
- **upload_record** _(retention: persistent)_ — YouTube upload status and history
  - fields: youtube_url, status, error_details, retry_count

## Integrations

- **Telegram** (required) — Bot API messaging and notifications
- **YouTube Data API** (required) — Video uploads and channel management
- **File Storage** (required) — Source media monitoring
Call external APIs against their real contract (correct endpoints, ids, params); credentials from env. Do not fake responses.

## Owner controls

- Configure source folder/URL
- Enable/disable auto-upload mode
- Edit title templates
- Approve/reject individual uploads

## Notifications

- Upload success with YouTube link
- Error alerts with retry options
- New media detection confirmation

## Permissions & privacy

- Secure storage of YouTube API credentials
- Telegram chat access for notifications
- Source folder/URL access permissions

## Edge cases

- No new files detected during polling
- Invalid media package (missing audio/images)
- YouTube API rate limits exceeded

## Required tests

- End-to-end test from media detection to YouTube upload with approval flow
- Error handling test with retry logic

## Assumptions

- Owner provides stable source URL/folder
- YouTube API quota is sufficient
- Filename ordering reflects desired slide sequence
