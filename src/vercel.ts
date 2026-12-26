const ChatCompletions: typeof import("./chat-completions") = require("./chat-completions");
const { complete }: typeof import("./complete") = require("./complete");
const {
  ready,
  transcribe,
}: typeof import("./local-services") = require("./local-services");
const { HeadStart }: typeof import("./head-start") = require("./head-start");
const { normalizeBaseUrl, chatCompletionsPath } = require("./gateway-url");
const {
  validModel,
  hasCapability,
}: typeof import("./providers") = require("./providers");

const base = "https://ai-gateway.vercel.sh/v1";
async function gatewayModels(request = fetch) {
  const response = await request(base + "/models", {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Vercel AI Gateway model list unavailable.");
  const { data } = await response.json();
  return data
    .filter(
      (m) =>
        validModel("vercel", m?.id) &&
        m.type === "language" &&
        hasCapability(m.modalities?.input, "image") &&
        hasCapability(m.modalities?.output, "text") &&
        (m.supported_parameters == null
          ? hasCapability(m.tags, "tool-use")
          : hasCapability(m.supported_parameters, "tools")) &&
        !/(?:-|:|\/)batch$/.test(m.id),
    )
    .map(({ id }) => ({ id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

class WhisperGateway extends ChatCompletions {
  static rate = 16000;

  constructor(...args: ConstructorParameters<typeof ChatCompletions>) {
    super(...args);
    this.speech.useLocalTranscription(
      (audio, signal) =>
        transcribe(audio, this.request, signal, this.language, this.tr),
      this.partial && ((text) => this.partial(text)),
      (text) =>
        complete(
          this.head?.remainder(text) ?? text,
          this.shortcuts,
          this.language,
        ),
      { raw: true },
    );
    if (this.headStart) this.head = new HeadStart(this, this.speech);
  }
  voiceReady() {
    return ready("whisper", this.request);
  }
}
class Vercel extends WhisperGateway {
  static stream = true;
  static label = "Vercel AI Gateway";
  static endpoint = base + "/chat/completions";
}

class CustomGateway extends WhisperGateway {
  static label = "Custom gateway";

  constructor(key, options, request) {
    super(key, options, request);
    const root = normalizeBaseUrl(options.baseUrl);
    this.endpoint = root + chatCompletionsPath(root);
  }
}

export = { Vercel, CustomGateway, WhisperGateway, gatewayModels };
