import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { registerMainMenuItem, inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getSource, setSource } from "../storage.js";
import type { SourceItem } from "../types.js";

registerMainMenuItem({ label: "⚙️ Settings", data: "settings:edit", order: 30 });

const composer = new Composer<Ctx>();

composer.callbackQuery("settings:edit", async (ctx) => {
  await ctx.answerCallbackQuery();
  const source = getSource();
  const autoUpload = ctx.session.autoUpload ?? false;
  const titleTemplate = ctx.session.titleTemplate ?? "Auto-generated video";
  const sourceStatus = source ? source.url : "Not configured";

  await ctx.editMessageText(
    `Upload settings:\n\n` +
    `Auto-upload: ${autoUpload ? "On" : "Off"}\n` +
    `Source: ${sourceStatus}\n` +
    `Title template: ${titleTemplate}`,
    {
      reply_markup: inlineKeyboard([
        [inlineButton(autoUpload ? "🟢 Auto-upload: On" : "🔴 Auto-upload: Off", "settings:toggle_auto")],
        [inlineButton("📁 Set source URL", "settings:source_url")],
        [inlineButton("📝 Edit title template", "settings:title_template")],
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    },
  );
});

composer.callbackQuery("settings:toggle_auto", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.autoUpload = !(ctx.session.autoUpload ?? false);
  const enabled = ctx.session.autoUpload;

  await ctx.editMessageText(
    `Auto-upload ${enabled ? "enabled" : "disabled"}.`,
    {
      reply_markup: inlineKeyboard([
        [inlineButton(enabled ? "🟢 Auto-upload: On" : "🔴 Auto-upload: Off", "settings:toggle_auto")],
        [inlineButton("⬅️ Back to settings", "settings:edit")],
      ]),
    },
  );
});

composer.callbackQuery("settings:source_url", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = "awaiting_source_url";

  await ctx.editMessageText(
    "Send me the folder URL or path to monitor for new media.",
  );
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "awaiting_source_url") return next();

  const url = ctx.message.text.trim();
  if (url.length < 3) {
    await ctx.reply("That doesn't look like a valid URL. Try again.");
    return;
  }

  const source: SourceItem = {
    url,
    lastCheckedTimestamp: Date.now(),
    pollingInterval: 300,
  };
  setSource(source);
  ctx.session.sourceUrl = url;
  ctx.session.step = "idle";

  await ctx.reply(
    `Source set to:\n${url}`,
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to settings", "settings:edit")]]) },
  );
});

composer.callbackQuery("settings:title_template", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = "awaiting_title_template";

  await ctx.editMessageText(
    "Send me the title template. Use {date} for the current date.",
  );
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "awaiting_title_template") return next();

  const template = ctx.message.text.trim();
  if (template.length < 1) {
    await ctx.reply("Template can't be empty. Try again.");
    return;
  }

  ctx.session.titleTemplate = template;
  ctx.session.step = "idle";

  await ctx.reply(
    `Title template set to:\n${template}`,
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to settings", "settings:edit")]]) },
  );
});

export default composer;
