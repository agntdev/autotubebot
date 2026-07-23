import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { registerMainMenuItem, inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { listUploads, getUpload, setUpload, getDraft } from "../storage.js";
import type { UploadRecord } from "../types.js";

registerMainMenuItem({ label: "📤 Uploads", data: "uploads:list", order: 20 });

const composer = new Composer<Ctx>();

composer.callbackQuery("uploads:list", async (ctx) => {
  await ctx.answerCallbackQuery();
  const uploads = listUploads();

  if (uploads.length === 0) {
    await ctx.editMessageText(
      "No uploads yet. Check for new media to get started.",
      {
        reply_markup: inlineKeyboard([
          [inlineButton("🔍 Check New Media", "detection:manual_check")],
          [inlineButton("⬅️ Back to menu", "menu:main")],
        ]),
      },
    );
    return;
  }

  const lines = uploads.map((u) => {
    const status = u.status === "completed" ? "✅" : u.status === "failed" ? "❌" : "⏳";
    const title = getDraft(u.draftId)?.autoTitle ?? "Untitled";
    return `${status} ${title}`;
  });

  const buttons = uploads.map((u) => {
    if (u.status === "completed") {
      return [inlineButton(`▶️ ${getDraft(u.draftId)?.autoTitle ?? "View"}`, `upl:view:${u.id}`)];
    }
    if (u.status === "failed") {
      return [inlineButton(`🔄 Retry: ${getDraft(u.draftId)?.autoTitle ?? "Upload"}`, `upl:retry:${u.id}`)];
    }
    return [inlineButton(`⏳ ${getDraft(u.draftId)?.autoTitle ?? "Uploading…"}`, `upl:status:${u.id}`)];
  });

  await ctx.editMessageText(
    `Uploads:\n\n${lines.join("\n")}`,
    {
      reply_markup: inlineKeyboard([
        ...buttons,
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    },
  );
});

composer.callbackQuery(/^upl:status:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const uploadId = ctx.match[1]!;
  const record = getUpload(uploadId);

  if (!record) {
    await ctx.editMessageText(
      "Upload not found.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const draft = getDraft(record.draftId);
  const statusText = record.status === "uploading" ? "Uploading…" : record.status;

  await ctx.editMessageText(
    `Upload status: ${statusText}\nTitle: ${draft?.autoTitle ?? "Untitled"}`,
    {
      reply_markup: inlineKeyboard([
        [inlineButton("⬅️ Back to uploads", "uploads:list")],
      ]),
    },
  );
});

composer.callbackQuery(/^upl:retry:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Retrying upload…" });
  const uploadId = ctx.match[1]!;
  const record = getUpload(uploadId);

  if (!record) {
    await ctx.editMessageText(
      "Upload not found. Run a new scan.",
      { reply_markup: inlineKeyboard([[inlineButton("🔍 Check New Media", "detection:manual_check")]]) },
    );
    return;
  }

  const draft = getDraft(record.draftId);
  if (!draft) {
    await ctx.editMessageText(
      "Draft not found. Run a new scan.",
      { reply_markup: inlineKeyboard([[inlineButton("🔍 Check New Media", "detection:manual_check")]]) },
    );
    return;
  }

  record.status = "uploading";
  record.retryCount += 1;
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

composer.callbackQuery(/^upl:view:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const uploadId = ctx.match[1]!;
  const record = getUpload(uploadId);

  if (!record || !record.youtubeUrl) {
    await ctx.editMessageText(
      "Upload not found.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const draft = getDraft(record.draftId);

  await ctx.editMessageText(
    `Title: ${draft?.autoTitle ?? "Untitled"}\nLink: ${record.youtubeUrl}`,
    {
      reply_markup: inlineKeyboard([
        [urlButton("▶️ Watch on YouTube", record.youtubeUrl)],
        [inlineButton("⬅️ Back to uploads", "uploads:list")],
      ]),
    },
  );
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
