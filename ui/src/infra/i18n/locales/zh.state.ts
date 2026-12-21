import { registerTranslations } from "../i18n";
import { ZH } from "./zh";
import { messages } from "../../host/host.generated";

registerTranslations(ZH, {
  [messages.state.failed]: "{path}：{error}",
});
