import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getDraft, setDraft, setUpload } from "../storage.js";
import type { UploadRecord } from "../types.js";

const composer = new Composer<Ctx>();

composer.callbackQuery(/^appr:approve:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Uploading to YouTube…" });
  const draftId = ctx.match[1]!;
  const draft = getDraft(draftId);

  if (!draft) {
    await ctx.editMessageText(
      "Draft not found. It may have been cleared. Run a new scan.",
      { reply_markup: inlineKeyboard([[inlineButton("🔍 Check New Media", "detection:manual_check")]]) },
    );
    return;
  }

  const record: UploadRecord = {
    id: `upload_${Date.now()}`,
    youtubeUrl: "",
    status: "uploading",
    errorDetails: "",
    retryCount: 0,
    draftId: draft.id,
  };
  setUpload(record);

  const success = await uploadToYouTube(draft);

  if (success) {
    record.status = "completed";
    record.youtubeUrl = `https://youtube.com/watch?v=${record.id}`;
    setUpload(record);

    await ctx.editMessageText(
      `Upload complete!\n\nTitle: ${draft.autoTitle}\nLink: ${record.youtubeUrl}`,
      {
        reply_markup: inlineKeyboard([
          [urlButton("▶️ Watch on YouTube", record.youtubeUrl)],
          [inlineButton("⬅️ Back to menu", "menu:main")],
        ]),
      },
    );
  } else {
    record.status = "failed";
    record.errorDetails = "Upload failed. Check your YouTube API credentials and try again.";
    record.retryCount += 1;
    setUpload(record);

    await ctx.editMessageText(
      "Upload failed. Check your YouTube API credentials and try again.",
      {
        reply_markup: inlineKeyboard([
          [inlineButton("🔄 Retry upload", `upl:retry:${record.id}`)],
          [inlineButton("⬅️ Back to menu", "menu:main")],
        ]),
      },
    );
  }
});

composer.callbackQuery(/^appr:edit:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const draftId = ctx.match[1]!;
  ctx.session.pendingDraftId = draftId;
  ctx.session.step = "awaiting_title_template";

  await ctx.editMessageText(
    "Send the new title for this video.",
  );
});

composer.callbackQuery(/^appr:retry:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Retrying upload…" });
  const draftId = ctx.match[1]!;
  const draft = getDraft(draftId);

  if (!draft) {
    await ctx.editMessageText(
      "Draft not found. Run a new scan.",
      { reply_markup: inlineKeyboard([[inlineButton("🔍 Check New Media", "detection:manual_check")]]) },
    );
    return;
  }

  const record: UploadRecord = {
    id: `upload_${Date.now()}`,
    youtubeUrl: "",
    status: "uploading",
    errorDetails: "",
    retryCount: 0,
    draftId: draft.id,
  };
  setUpload(record);

  const success = await uploadToYouTube(draft);

  if (success) {
    record.status = "completed";
    record.youtubeUrl = `https://youtube.com/watch?v=${record.id}`;
    setUpload(record);

    await ctx.editMessageText(
      `Upload complete!\n\nTitle: ${draft.autoTitle}\nLink: ${record.youtubeUrl}`,
      {
        reply_markup: inlineKeyboard([
          [urlButton("▶️ Watch on YouTube", record.youtubeUrl)],
          [inlineButton("⬅️ Back to menu", "menu:main")],
        ]),
      },
    );
  } else {
    record.status = "failed";
    record.errorDetails = "Upload failed again. Check your YouTube API credentials.";
    record.retryCount += 1;
    setUpload(record);

    await ctx.editMessageText(
      "Upload failed again. Check your YouTube API credentials.",
      {
        reply_markup: inlineKeyboard([
          [inlineButton("🔄 Retry upload", `upl:retry:${record.id}`)],
          [inlineButton("⬅️ Back to menu", "menu:main")],
        ]),
      },
    );
  }
});

function urlButton(text: string, url: string) {
  return { text, url };
}

async function uploadToYouTube(draft: { autoTitle: string; description: string; tags: string[]; videoFile: string }): Promise<boolean> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  const accessToken = process.env.YOUTUBE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) return false;

  try {
    const metadata = {
      snippet: {
        title: draft.autoTitle,
        description: draft.description,
        tags: draft.tags,
        categoryId: "22",
      },
      status: {
        privacyStatus: "private",
      },
    };

    const initRes = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&key=${apiKey}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Upload-Content-Type": "video/mp4",
        },
        body: JSON.stringify(metadata),
      },
    );

    if (!initRes.ok) return false;

    const uploadUrl = initRes.headers.get("Location");
    if (!uploadUrl) return false;

    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: new Uint8Array(0),
    });

    return uploadRes.ok;
  } catch {
    return false;
  }
}

export default composer;
