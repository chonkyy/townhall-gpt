// Runs before the legacy app (ES modules evaluate imports in order).
import { THApi } from "./api";
import { THCards } from "./cards";
window.THApi = THApi;
window.THCards = THCards;
