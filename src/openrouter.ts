const ChatCompletions: typeof import("./chat-completions") = require("./chat-completions");
const { WhisperGateway }: typeof import("./vercel") = require("./vercel");
const { routerModels }: typeof import("./providers") = require("./providers");

async function catalog(request = fetch) {
  const response = await request("https://openrouter.ai/api/v1/models", {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("OpenRouter model list unavailable.");
  return routerModels((await response.json()).data);
}

// Through OpenRouter, this one garbles the names of optional fields. It gave 0
// of 11 readable boxes until every field was required, and then 11 of 11.
const muse = "meta/muse-ember-1.1";
// Short answers matter more than long thinking for one click at a time.
const quick = (model) =>
  ["google/gemini-3.5-flash", "google/gemini-4-neon"].includes(model) ||
  model.startsWith("openai/gpt-6")
    ? { reasoning: { effort: "low" } }
    : model === muse
      ? // Its default is the highest effort.
        { reasoning: { effort: "high" } }
      : {};

class OpenRouter extends ChatCompletions {
  declare audioEnabled: boolean;
  static stream = true;
  static label = "OpenRouter";
  static endpoint = "https://openrouter.ai/api/v1/chat/completions";
  static headers = { "X-Title": "Opensky" };
  static rate = 24000;
  fillsEveryField() {
    return this.model === muse;
  }
  options() {
    return quick(this.model);
  }
  async voiceReady() {
    if (!this.audioEnabled)
      throw Error("Choose an OpenRouter model with audio input in Settings.");
  }
}
// The same service, with speech turned into text on this computer. It works
// with every model that can see the screen, not only those that hear audio.
class OpenRouterText extends WhisperGateway {
  static stream = true;
  static label = OpenRouter.label;
  static endpoint = OpenRouter.endpoint;
  static headers = OpenRouter.headers;
  fillsEveryField() {
    return this.model === muse;
  }
  options() {
    return quick(this.model);
  }
}
export = { OpenRouter, OpenRouterText, catalog };
