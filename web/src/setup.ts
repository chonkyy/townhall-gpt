// Runs before the legacy app (ES modules evaluate imports in order).
import { THApi } from "./api";
window.THApi = THApi;
