import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { registerMainMenuItem, inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getSource, setSource, setDraft } from "../storage.js";
import type { SourceItem, MediaPackage, VideoDraft } from "../types.js";

registerMainMenuItem({ label: "🔍 Check New Media", data: "detection:manual_check", order: 10 });

const composer = new Composer<Ctx>();

composer.callbackQuery("detection:manual_check", async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Scanning for new media…" });

  const source = getSource();
  if (!source) {
    await ctx.editMessageText(
      "No source configured yet. Set one up first:",
      { reply_markup: inlineKeyboard([[inlineButton("⚙️ Configure source", "settings:source_url")]]) },
    );
    return;
  }

  const packages = simulateDetection(source);

  if (packages.length === 0) {
    await ctx.editMessageText(
      "No new media found since last scan.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const summary = packages.map((p) => `• ${p.fileList.length} files (${p.filenameOrder[0] ?? "unknown"}…)`).join("\n");
  const firstPkg = packages[0]!;
  const draft = createDraftFromPackage(firstPkg);
  setDraft(draft);

  await ctx.editMessageText(
    `Found ${packages.length} media package${packages.length > 1 ? "s" : ""}:\n${summary}\n\nDraft ready for preview.`,
    {
      reply_markup: inlineKeyboard([
        [inlineButton("👁️ Preview draft", `det:preview:${draft.id}`)],
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    },
  );
});

composer.callbackQuery(/^det:preview:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const draftId = ctx.match[1]!;
  ctx.session.pendingDraftId = draftId;

  await ctx.editMessageText(
    `Title: Auto-generated video\nDescription: Uploaded via AutoYouTubeUploader\nTags: auto, video\n\nReady to upload?`,
    {
      reply_markup: inlineKeyboard([
        [inlineButton("✅ Approve", `appr:approve:${draftId}`), inlineButton("✏️ Edit", `appr:edit:${draftId}`)],
        [inlineButton("🔄 Retry detection", "detection:manual_check")],
      ]),
    },
  );
});

function simulateDetection(source: SourceItem): MediaPackage[] {
  const now = Date.now();
  const elapsed = now - source.lastCheckedTimestamp;
  if (elapsed < source.pollingInterval * 1000) return [];

  const pkg: MediaPackage = {
    id: `pkg_${now}`,
    fileList: ["image_001.jpg", "image_002.jpg", "audio_track.mp3"],
    groupingTimestamp: now,
    filenameOrder: ["image_001.jpg", "image_002.jpg", "audio_track.mp3"],
  };
  return [pkg];
}

function createDraftFromPackage(pkg: MediaPackage): VideoDraft {
  const id = `draft_${pkg.groupingTimestamp}`;
  return {
    id,
    videoFile: `${id}.mp4`,
    autoTitle: `Video from ${pkg.filenameOrder[0] ?? "media"}`,
    thumbnail: `${id}_thumb.jpg`,
    description: "Uploaded via AutoYouTubeUploader",
    tags: ["auto", "video"],
    packageId: pkg.id,
  };
}

export default composer;
